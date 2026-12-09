-- Ensure student_profiles has an explicit enrollment_date (Admission Date) column
ALTER TABLE public.student_profiles
ADD COLUMN IF NOT EXISTS enrollment_date DATE;

-- Index for fast Admission Date / Month / Range queries
CREATE INDEX IF NOT EXISTS idx_student_profiles_enrollment_date
ON public.student_profiles (enrollment_date);
