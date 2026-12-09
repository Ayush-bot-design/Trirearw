-- TRIYUGA CLASSES Database Optimization Script
-- This script adds indexes to frequently queried columns to improve performance as data grows.

-- 1. Optimization for Invoices (Fees Management)
-- Speeds up overdue/upcoming filters and student ledger lookups
CREATE INDEX IF NOT EXISTS idx_invoices_student_id ON invoices(student_id);
CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status);
CREATE INDEX IF NOT EXISTS idx_invoices_due_date ON invoices(due_date);

-- 2. Optimization for Transactions (Ledger & Collections)
-- Speeds up balance calculations and collection reports
CREATE INDEX IF NOT EXISTS idx_transactions_invoice_id ON transactions(invoice_id);
CREATE INDEX IF NOT EXISTS idx_transactions_student_id ON transactions(student_id);
CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date);

-- 3. Optimization for Student Profiles
-- Speeds up batch-wise filtering and status-based lookups
CREATE INDEX IF NOT EXISTS idx_student_profiles_student_id ON student_profiles(student_id);
CREATE INDEX IF NOT EXISTS idx_student_profiles_status ON student_profiles(status);
CREATE INDEX IF NOT EXISTS idx_student_profiles_batch_id ON student_profiles(batch_id);

-- 4. Optimization for Attendance
-- Speeds up attendance history lookups
CREATE INDEX IF NOT EXISTS idx_student_attendance_student_id ON student_attendance(student_id);
CREATE INDEX IF NOT EXISTS idx_student_attendance_date ON student_attendance(date);

-- 5. Optimization for Batch Assignments
CREATE INDEX IF NOT EXISTS idx_student_batches_student_id ON student_batches(student_id);
CREATE INDEX IF NOT EXISTS idx_student_batches_batch_id ON student_batches(batch_id);

-- 6. Optimization for Staff and Payroll (if applicable)
-- CREATE INDEX IF NOT EXISTS idx_staff_status ON staff(status);
