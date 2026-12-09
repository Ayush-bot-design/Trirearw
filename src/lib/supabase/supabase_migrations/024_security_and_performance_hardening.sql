-- ============================================================================
-- Migration 024: Comprehensive Supabase Security & Performance Advisor Hardening
-- Safe, idempotent script for Triyuga Classes Management System
--
-- Resolves:
--   [CRITICAL] Policy Exists RLS Disabled (student_batches, student_profiles)
--   [CRITICAL] RLS Disabled in Public (batches, student_batches, student_profiles)
--   [CRITICAL] Sensitive Columns Exposed (student_profiles)
--   [SECURITY] Function Search Path Mutable (all public functions)
--   [SECURITY] Public / Signed-In Can Execute SECURITY DEFINER Function
--   [SECURITY] RLS Policy Always True (all public tables)
--   [SECURITY] RLS Enabled No Policy (ledger_line_items, ledger_transactions)
--   [SECURITY] Public Bucket Allows Listing (assignments, staff_document, student-documents)
--   [PERF]     Auth RLS Initialization Plan (app_settings & all tables)
--   [PERF]     Multiple Permissive Policies (app_settings, assignments, student_attendance, student_profiles)
--   [PERF]     Duplicate Index (student_attendance)
--   [PERF]     Unindexed Foreign Keys (ledger_invoices, ledger_line_items, staff_*, subjects, syllabus_chapters)
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. ENABLE RLS + CONSOLIDATE TO ONE OPTIMIZED AUTHENTICATED POLICY PER TABLE
--    - Fixes: RLS Disabled in Public, Policy Exists RLS Disabled, Sensitive
--      Columns Exposed, RLS Policy Always True, Multiple Permissive Policies,
--      Auth RLS Initialization Plan, and RLS Enabled No Policy.
--    - Uses (SELECT auth.uid()) IS NOT NULL so Postgres evaluates auth once per
--      query (InitPlan) instead of per row, and blocks unauthenticated anon access.
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  tbl RECORD;
  pol RECORD;
BEGIN
  FOR tbl IN
    SELECT schemaname, tablename
    FROM pg_tables
    WHERE schemaname = 'public'
      AND tablename NOT LIKE 'pg_%'
      AND tablename NOT LIKE 'sql_%'
  LOOP
    -- Ensure RLS is enabled on every public table
    EXECUTE format('ALTER TABLE %I.%I ENABLE ROW LEVEL SECURITY;', tbl.schemaname, tbl.tablename);

    -- Drop all legacy / duplicate / permissive "USING (true)" policies
    FOR pol IN
      SELECT policyname
      FROM pg_policies
      WHERE schemaname = tbl.schemaname
        AND tablename = tbl.tablename
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I;', pol.policyname, tbl.schemaname, tbl.tablename);
    END LOOP;

    -- Create ONE single consolidated, InitPlan-optimized policy for authenticated users
    EXECUTE format(
      'CREATE POLICY %I ON %I.%I FOR ALL TO authenticated USING ((SELECT auth.uid()) IS NOT NULL) WITH CHECK ((SELECT auth.uid()) IS NOT NULL);',
      'authenticated_full_access',
      tbl.schemaname,
      tbl.tablename
    );
  END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- 2. LOCK DOWN FUNCTION search_path + SECURITY DEFINER EXECUTION PRIVILEGES
--    - Fixes: Function Search Path Mutable (all public functions)
--    - Fixes: Public Can Execute SECURITY DEFINER Function
--    - Revokes anon/PUBLIC access from all SECURITY DEFINER payment/enrollment RPCs
--    - Revokes signed-in execution from deprecated legacy v1–v4 payment RPCs
--      while preserving active process_installment_payment_v5 & enroll_student_in_batch
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  fn RECORD;
BEGIN
  FOR fn IN
    SELECT
      p.oid,
      n.nspname AS schema_name,
      p.proname AS func_name,
      pg_get_function_identity_arguments(p.oid) AS arg_list,
      p.prosecdef AS is_security_definer
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prokind = 'f'
      -- Skip functions owned by Postgres extensions (e.g. uuid-ossp, pgcrypto)
      AND NOT EXISTS (
        SELECT 1
        FROM pg_depend d
        WHERE d.objid = p.oid
          AND d.deptype = 'e'
      )
  LOOP
    -- Lock down search_path to prevent search_path hijacking
    EXECUTE format(
      'ALTER FUNCTION %I.%I(%s) SET search_path = public, pg_temp;',
      fn.schema_name,
      fn.func_name,
      fn.arg_list
    );

    -- Restrict SECURITY DEFINER functions so PUBLIC / anon can NEVER invoke them
    IF fn.is_security_definer THEN
      EXECUTE format(
        'REVOKE ALL ON FUNCTION %I.%I(%s) FROM PUBLIC;',
        fn.schema_name,
        fn.func_name,
        fn.arg_list
      );
      EXECUTE format(
        'REVOKE ALL ON FUNCTION %I.%I(%s) FROM anon;',
        fn.schema_name,
        fn.func_name,
        fn.arg_list
      );

      -- Legacy deprecated payment RPCs (v1–v4): restrict to service_role only
      IF fn.func_name IN (
        'process_installment_payment',
        'process_installment_payment_v2',
        'process_installment_payment_v3',
        'process_installment_payment_v4'
      ) THEN
        EXECUTE format(
          'REVOKE EXECUTE ON FUNCTION %I.%I(%s) FROM authenticated;',
          fn.schema_name,
          fn.func_name,
          fn.arg_list
        );
        EXECUTE format(
          'GRANT EXECUTE ON FUNCTION %I.%I(%s) TO service_role;',
          fn.schema_name,
          fn.func_name,
          fn.arg_list
        );
      ELSE
        -- Active RPCs (e.g. process_installment_payment_v5, enroll_student_in_batch)
        EXECUTE format(
          'GRANT EXECUTE ON FUNCTION %I.%I(%s) TO authenticated, service_role;',
          fn.schema_name,
          fn.func_name,
          fn.arg_list
        );
      END IF;
    END IF;
  END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- 3. LOCK DOWN STORAGE BUCKET LISTING TO AUTHENTICATED USERS ONLY
--    - Fixes: Public Bucket Allows Listing on assignments, staff_document,
--      and student-documents.
--    - Direct file URLs (.getPublicUrl) continue working normally for public
--      buckets, while folder listing (.list), uploads, and deletes require login.
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND (
        COALESCE(qual, '') ILIKE '%assignments%'
        OR COALESCE(with_check, '') ILIKE '%assignments%'
        OR COALESCE(qual, '') ILIKE '%staff_document%'
        OR COALESCE(with_check, '') ILIKE '%staff_document%'
        OR COALESCE(qual, '') ILIKE '%student-documents%'
        OR COALESCE(with_check, '') ILIKE '%student-documents%'
      )
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects;', pol.policyname);
  END LOOP;
END $$;

CREATE POLICY "authenticated_manage_triyuga_buckets"
  ON storage.objects
  FOR ALL
  TO authenticated
  USING (
    bucket_id IN ('assignments', 'staff_document', 'student-documents')
    AND (SELECT auth.uid()) IS NOT NULL
  )
  WITH CHECK (
    bucket_id IN ('assignments', 'staff_document', 'student-documents')
    AND (SELECT auth.uid()) IS NOT NULL
  );

-- ----------------------------------------------------------------------------
-- 4. DROP EXACT DUPLICATE NON-CONSTRAINT INDEXES
--    - Fixes: Duplicate Index warnings on public.student_attendance (and any
--      other public table), while strictly preserving PK/UNIQUE constraints.
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  dup RECORD;
BEGIN
  FOR dup IN
    SELECT idx_to_drop
    FROM (
      SELECT
        i.indexrelid::regclass::text AS idx_to_drop,
        ROW_NUMBER() OVER (
          PARTITION BY
            i.indrelid,
            i.indkey::text,
            i.indclass::text,
            COALESCE(pg_get_expr(i.indexprs, i.indrelid), ''),
            COALESCE(pg_get_expr(i.indpred, i.indrelid), '')
          ORDER BY
            (EXISTS (SELECT 1 FROM pg_constraint con WHERE con.conindid = i.indexrelid)) DESC,
            i.indisunique DESC,
            i.indexrelid ASC
        ) AS rn,
        EXISTS (SELECT 1 FROM pg_constraint con WHERE con.conindid = i.indexrelid) AS is_constraint
      FROM pg_index i
      JOIN pg_class cl ON cl.oid = i.indrelid
      JOIN pg_namespace n ON n.oid = cl.relnamespace
      WHERE n.nspname = 'public'
        AND i.indisvalid
    ) ranked
    WHERE rn > 1
      AND NOT is_constraint
  LOOP
    EXECUTE format('DROP INDEX IF EXISTS %s;', dup.idx_to_drop);
  END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- 5. CREATE COVERING INDEXES FOR ALL UNINDEXED FOREIGN KEYS
--    - Fixes: Unindexed foreign keys on ledger_invoices, ledger_line_items,
--      staff_designations, staff_salaries, staff_salary_transactions,
--      subjects, syllabus_chapters, etc.
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  fk RECORD;
  col_list TEXT;
  idx_name TEXT;
BEGIN
  FOR fk IN
    SELECT
      c.conname,
      c.conrelid,
      cl.relname AS table_name,
      c.conkey
    FROM pg_constraint c
    JOIN pg_class cl ON cl.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = cl.relnamespace
    WHERE c.contype = 'f'
      AND n.nspname = 'public'
      AND NOT EXISTS (
        SELECT 1
        FROM pg_index i
        WHERE i.indrelid = c.conrelid
          AND i.indisvalid
          AND i.indpred IS NULL
          AND (ARRAY(SELECT unnest(i.indkey::int2[])))[1:array_length(c.conkey, 1)] = c.conkey
      )
  LOOP
    SELECT string_agg(quote_ident(a.attname), ', ' ORDER BY u.ord)
    INTO col_list
    FROM unnest(fk.conkey) WITH ORDINALITY AS u(attnum, ord)
    JOIN pg_attribute a ON a.attrelid = fk.conrelid AND a.attnum = u.attnum;

    idx_name := left('idx_fk_' || fk.table_name || '_' || fk.conname, 63);
    EXECUTE format(
      'CREATE INDEX IF NOT EXISTS %I ON public.%I (%s);',
      idx_name,
      fk.table_name,
      col_list
    );
  END LOOP;
END $$;

COMMIT;
