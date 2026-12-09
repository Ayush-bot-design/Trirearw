-- Migration: Add category column to assignments and create assignment_categories table

-- 1. Add category column to assignments if not exists
ALTER TABLE public.assignments ADD COLUMN IF NOT EXISTS category TEXT;

-- 2. Create assignment_categories table if not exists
CREATE TABLE IF NOT EXISTS public.assignment_categories (
    id TEXT PRIMARY KEY,
    name TEXT UNIQUE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 3. Enable RLS on assignment_categories
ALTER TABLE public.assignment_categories ENABLE ROW LEVEL SECURITY;

-- 4. Create RLS policies for assignment_categories
DROP POLICY IF EXISTS "Enable all for anon" ON public.assignment_categories;
CREATE POLICY "Enable all for anon" ON public.assignment_categories FOR ALL USING (true);

-- 5. Grant permissions
GRANT ALL ON TABLE public.assignment_categories TO anon, authenticated, service_role;
