-- Triyuga manual reception-ledger correction/refund workflow.
-- Apply only after the existing transactions table migrations have run.
-- No historical transaction is physically deleted by this migration.

ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS receipt_number TEXT;
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS reversed_at TIMESTAMPTZ;
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS reversal_reason TEXT;
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS reversed_by TEXT;

CREATE TABLE IF NOT EXISTS public.payment_adjustment_audit (
  id BIGSERIAL PRIMARY KEY,
  original_transaction_id TEXT NOT NULL,
  adjustment_transaction_id TEXT,
  action TEXT NOT NULL CHECK (action IN ('correction', 'refund')),
  amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  physical_receipt_number TEXT NOT NULL,
  reason TEXT NOT NULL,
  performed_by TEXT,
  performed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_payment_adjustment_audit_original
  ON public.payment_adjustment_audit(original_transaction_id);

CREATE OR REPLACE FUNCTION public.record_manual_payment_adjustment_v1(
  p_transaction_id TEXT,
  p_action TEXT,
  p_amount NUMERIC,
  p_receipt_number TEXT,
  p_reason TEXT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_original public.transactions%ROWTYPE;
  v_adjustment_id TEXT;
  v_paid NUMERIC(12,2);
  v_invoice_amount NUMERIC(12,2);
  v_new_status TEXT;
  v_already_refunded NUMERIC(12,2);
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication is required';
  END IF;
  IF COALESCE(BTRIM(p_receipt_number), '') = '' THEN
    RAISE EXCEPTION 'Physical receipt number is required';
  END IF;
  IF COALESCE(BTRIM(p_reason), '') = '' THEN
    RAISE EXCEPTION 'A reason is required';
  END IF;

  SELECT * INTO v_original
  FROM public.transactions
  WHERE id = p_transaction_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Original transaction not found'; END IF;
  IF COALESCE(v_original.status, 'Success') NOT IN ('Success', 'success') THEN
    RAISE EXCEPTION 'Only successful, unreversed transactions can be adjusted';
  END IF;
  IF COALESCE(v_original.type, '') NOT IN ('Payment', 'Income')
     AND COALESCE(v_original.category, '') NOT IN ('Fees', 'Fee') THEN
    RAISE EXCEPTION 'Selected record is not recognised as a fee payment';
  END IF;

  IF p_action = 'correction' THEN
    UPDATE public.transactions
       SET status = 'Reversed', reversed_at = NOW(),
           reversal_reason = BTRIM(p_reason),
           reversed_by = auth.uid()::TEXT
     WHERE id = p_transaction_id;

    INSERT INTO public.payment_adjustment_audit
      (original_transaction_id, action, amount, physical_receipt_number, reason, performed_by)
    VALUES
      (p_transaction_id, 'correction', ABS(v_original.amount), BTRIM(p_receipt_number), BTRIM(p_reason), auth.uid()::TEXT);

  ELSIF p_action = 'refund' THEN
    IF p_amount IS NULL OR p_amount <= 0 OR p_amount > ABS(v_original.amount) THEN
      RAISE EXCEPTION 'Refund amount must be positive and cannot exceed the original amount';
    END IF;
    IF EXISTS (
      SELECT 1 FROM public.payment_adjustment_audit
      WHERE original_transaction_id = p_transaction_id AND action = 'correction'
    ) THEN RAISE EXCEPTION 'A corrected/reversed payment cannot be refunded'; END IF;
    SELECT COALESCE(SUM(amount), 0) INTO v_already_refunded
      FROM public.payment_adjustment_audit
      WHERE original_transaction_id = p_transaction_id AND action = 'refund';
    IF v_already_refunded + p_amount > ABS(v_original.amount) THEN
      RAISE EXCEPTION 'Cumulative refunds cannot exceed the original payment amount';
    END IF;

    v_adjustment_id := 'REF-' || replace(gen_random_uuid()::TEXT, '-', '');
    INSERT INTO public.transactions
      (id, student_id, invoice_id, date, description, type, category, amount,
       status, payment_method, reference_id, receipt_number)
    VALUES
      (v_adjustment_id, v_original.student_id, v_original.invoice_id, CURRENT_DATE,
       'Manual refund against receipt ' || BTRIM(p_receipt_number), 'Refund', 'Fees Refund',
       -ABS(p_amount), 'Success', 'Reception Refund', BTRIM(p_receipt_number), BTRIM(p_receipt_number));

    INSERT INTO public.payment_adjustment_audit
      (original_transaction_id, adjustment_transaction_id, action, amount, physical_receipt_number, reason, performed_by)
    VALUES
      (p_transaction_id, v_adjustment_id, 'refund', ABS(p_amount), BTRIM(p_receipt_number), BTRIM(p_reason), auth.uid()::TEXT);
  ELSE
    RAISE EXCEPTION 'Unsupported action. Use correction or refund';
  END IF;

  IF v_original.invoice_id IS NOT NULL THEN
    SELECT amount INTO v_invoice_amount FROM public.invoices WHERE id = v_original.invoice_id FOR UPDATE;
    SELECT COALESCE(SUM(amount), 0) INTO v_paid
      FROM public.transactions
      WHERE invoice_id = v_original.invoice_id AND status IN ('Success', 'success')
        AND type IN ('Payment', 'Income', 'Refund');
    IF v_invoice_amount IS NOT NULL THEN
      IF v_paid >= v_invoice_amount THEN v_new_status := 'Paid';
      ELSIF v_paid > 0 THEN v_new_status := 'Partial';
      ELSE v_new_status := 'Unpaid'; END IF;
      UPDATE public.invoices SET status = v_new_status WHERE id = v_original.invoice_id;
    END IF;
  END IF;

  RETURN jsonb_build_object('ok', true, 'action', p_action,
    'original_transaction_id', p_transaction_id,
    'adjustment_transaction_id', v_adjustment_id,
    'invoice_status', v_new_status);
END;
$$;

REVOKE ALL ON FUNCTION public.record_manual_payment_adjustment_v1(TEXT,TEXT,NUMERIC,TEXT,TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_manual_payment_adjustment_v1(TEXT,TEXT,NUMERIC,TEXT,TEXT) TO authenticated;

COMMENT ON FUNCTION public.record_manual_payment_adjustment_v1(TEXT,TEXT,NUMERIC,TEXT,TEXT)
IS 'Records reception-ledger corrections and actual refunds without deleting original payment history. Requires authenticated user, physical receipt number and reason.';

ALTER TABLE public.payment_adjustment_audit ENABLE ROW LEVEL SECURITY;
-- No direct client policies are added. Audit writes occur through the SECURITY DEFINER RPC;
-- direct table access remains restricted unless a project-specific admin policy is added.
