# Triyuga payment ledger safeguards - staging guide

## Important scope
This update is for the reception's manual ledger workflow. It does not process or verify real cash/UPI movement. Reception's physical receipt remains the evidence that money was collected or returned.

## New migration
Apply `src/lib/supabase/supabase_migrations/025_manual_payment_corrections_refunds.sql` to a **separate staging Supabase project**, after the existing base schema and migrations that create/extend `public.transactions` and `public.invoices` (including migrations 008, 009 and 018). Do not apply to production as part of initial testing.

The migration adds receipt/audit columns, a restricted audit table, and `record_manual_payment_adjustment_v1`. The RPC requires an authenticated user, physical receipt number and reason. `correction` marks the original transaction `Reversed` without deleting it. `refund` creates a negative refund transaction linked through the audit table. Cumulative refunds are capped at the original amount.

## Render staging
- Create a separate Render service from a staging Git branch/repository.
- Use a separate Supabase staging project and its anon/public key in client configuration.
- Never put the Supabase service-role key in browser/Vite variables.
- Do not copy production student records into staging unless properly anonymized and authorized.
- Keep `.env` out of Git and out of the ZIP. Configure secrets in Render Environment settings.

## Required tests before any production use
1. Build and type-check the app in CI/Render.
2. Record a test payment and confirm it appears once in `transactions`.
3. Try correction with missing receipt number/reason; it must reject.
4. Correct a test payment; original row must remain with `Reversed` status and audit row must exist.
5. Record a partial refund; a negative refund row and audit row must exist and invoice balance/status must recalculate correctly.
6. Try refunding more than the original amount cumulatively; it must reject.
7. Try repeating a correction; it must reject.
8. Test the existing fee, invoice, receipt, student profile, attendance, batch, staff, expense and report workflows for regressions.

## Known limitations / review items
- The existing payment-entry RPC (`process_installment_payment_v5`) was not rewritten in this migration. Its transaction ID generation and idempotency behavior need a separate database-level review before claiming duplicate-submit protection.
- This change does not add a full refund/audit history screen; it adds the database audit trail and a guided correction/refund action from the existing student ledger control.
- The frontend's current payment-entry screens and legacy invoice fallback paths have not all been converted to a unified verified-write workflow.
- Invoice status recalculation assumes the existing `public.invoices` table has `amount` and `status` columns and that payment transactions use `Payment` or `Income` types. Confirm this against the staging schema.
- A physical refund must be completed at reception before staff select the actual-refund operation. A digital ledger entry does not transfer money.
- Build/test status: dependency installation timed out in this environment; no successful production build or live Supabase integration test is claimed.
