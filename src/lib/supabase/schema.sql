-- Supabase Schema for Triyuga Classes

-- Enable UUID extension (optional, if you want uuid instead of custom text IDs)
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-------------------------------------------------------------------------------
-- 1. Students Table
-------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.students (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    grade TEXT NOT NULL,
    contact TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Active',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-------------------------------------------------------------------------------
-- 2. Staff Table
-------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.staff (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    role TEXT NOT NULL,
    contact TEXT NOT NULL,
    department TEXT NOT NULL,
    salary NUMERIC NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-------------------------------------------------------------------------------
-- 3. Invoices Table
-------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.invoices (
    id TEXT PRIMARY KEY,
    student_id TEXT NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
    student_name TEXT NOT NULL,
    category TEXT NOT NULL,
    amount NUMERIC NOT NULL,
    due_date DATE NOT NULL,
    status TEXT NOT NULL DEFAULT 'Unpaid',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);


-------------------------------------------------------------------------------
-- 4. Transactions Table (Ledger)
-------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.transactions (
    id TEXT PRIMARY KEY,
    date DATE NOT NULL,
    description TEXT NOT NULL,
    type TEXT NOT NULL,
    category TEXT NOT NULL,
    amount NUMERIC NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);


-------------------------------------------------------------------------------
-- 5. Resources Table
-------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.resources (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Available',
    location TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);


-------------------------------------------------------------------------------
-- 6. Activity Logs Table
-------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.activity_logs (
    id SERIAL PRIMARY KEY,
    action TEXT NOT NULL,
    module TEXT NOT NULL,
    time TEXT NOT NULL,
    "user" TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-------------------------------------------------------------------------------
-- 7. Users Table (Simple Auth)
-------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.users (
    id TEXT PRIMARY KEY DEFAULT uuid_generate_v4(),
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL, -- In production, use hashed passwords or Supabase Auth
    full_name TEXT,
    role TEXT DEFAULT 'Admin',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

INSERT INTO public.users (username, password, full_name, role) VALUES
    ('admin', 'admin123', 'System Administrator', 'Admin')
ON CONFLICT (username) DO NOTHING;

-------------------------------------------------------------------------------
-- 8. Role Permissions Table
-------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.role_permissions (
    role TEXT PRIMARY KEY,
    permissions JSONB NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

INSERT INTO public.role_permissions (role, permissions) VALUES
    ('Admin', '{"dashboard": true, "students": true, "staff": true, "batches": true, "fees": true, "ledger": true, "resources": true}'),
    ('Receptionist', '{"dashboard": true, "students": true, "staff": false, "batches": false, "fees": true, "ledger": false, "resources": true}')
ON CONFLICT (role) DO NOTHING;

-------------------------------------------------------------------------------
-- 9. Row Level Security (RLS) configuration (Optional)
-------------------------------------------------------------------------------
-- By default, allowing public anon access for this proof-of-concept. 
-- In a real production app, you would lock this down via policies.
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Enable all for anon" ON public.students;
CREATE POLICY "Enable all for anon" ON public.students FOR ALL USING (true);

DROP POLICY IF EXISTS "Enable all for anon" ON public.staff;
CREATE POLICY "Enable all for anon" ON public.staff FOR ALL USING (true);

DROP POLICY IF EXISTS "Enable all for anon" ON public.invoices;
CREATE POLICY "Enable all for anon" ON public.invoices FOR ALL USING (true);

DROP POLICY IF EXISTS "Enable all for anon" ON public.transactions;
CREATE POLICY "Enable all for anon" ON public.transactions FOR ALL USING (true);

DROP POLICY IF EXISTS "Enable all for anon" ON public.resources;
CREATE POLICY "Enable all for anon" ON public.resources FOR ALL USING (true);

DROP POLICY IF EXISTS "Enable all for anon" ON public.activity_logs;
CREATE POLICY "Enable all for anon" ON public.activity_logs FOR ALL USING (true);

DROP POLICY IF EXISTS "Enable all for anon" ON public.users;
CREATE POLICY "Enable all for anon" ON public.users FOR ALL USING (true);

DROP POLICY IF EXISTS "Enable all for anon" ON public.role_permissions;
CREATE POLICY "Enable all for anon" ON public.role_permissions FOR ALL USING (true);

-------------------------------------------------------------------------------
-- 10. Enquiries Table
-------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.enquiries (
    id TEXT PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL,
    contact TEXT NOT NULL,
    whatsapp TEXT,
    address TEXT,
    current_class TEXT,
    status TEXT NOT NULL DEFAULT 'New',
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.enquiries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Enable all for anon" ON public.enquiries;
CREATE POLICY "Enable all for anon" ON public.enquiries FOR ALL USING (true);

-------------------------------------------------------------------------------
-- Explicit Grants (Required for PostgREST by May 30, 2026 Supabase Update)
-------------------------------------------------------------------------------
GRANT ALL ON TABLE public.students TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.staff TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.invoices TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.transactions TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.resources TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.activity_logs TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.users TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.role_permissions TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.enquiries TO anon, authenticated, service_role;

-------------------------------------------------------------------------------
-- 11. Grades Table
-------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.grades (
    id TEXT PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.grades ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Enable all for anon" ON public.grades;
CREATE POLICY "Enable all for anon" ON public.grades FOR ALL USING (true);
GRANT ALL ON TABLE public.grades TO anon, authenticated, service_role;


-------------------------------------------------------------------------------
-- 12. Assignments Table
-------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.assignments (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    url TEXT NOT NULL,
    uploaded_by TEXT NOT NULL,
    category TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.assignments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Enable all for anon" ON public.assignments;
CREATE POLICY "Enable all for anon" ON public.assignments FOR ALL USING (true);
GRANT ALL ON TABLE public.assignments TO anon, authenticated, service_role;


-------------------------------------------------------------------------------
-- 13. Assignment Categories Table
-------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.assignment_categories (
    id TEXT PRIMARY KEY,
    name TEXT UNIQUE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.assignment_categories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Enable all for anon" ON public.assignment_categories;
CREATE POLICY "Enable all for anon" ON public.assignment_categories FOR ALL USING (true);
GRANT ALL ON TABLE public.assignment_categories TO anon, authenticated, service_role;


-------------------------------------------------------------------------------
-- 14. Subjects Table
-------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.subjects (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    grade_id TEXT NOT NULL REFERENCES public.grades(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    UNIQUE (name, grade_id)
);

ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Enable all for anon" ON public.subjects;
CREATE POLICY "Enable all for anon" ON public.subjects FOR ALL USING (true);
GRANT ALL ON TABLE public.subjects TO anon, authenticated, service_role;


-------------------------------------------------------------------------------
-- 15. Syllabus Chapters Table
-------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.syllabus_chapters (
    id TEXT PRIMARY KEY,
    subject_id TEXT NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    assignment_done BOOLEAN DEFAULT FALSE NOT NULL,
    objective_test_done BOOLEAN DEFAULT FALSE NOT NULL,
    subjective_test_done BOOLEAN DEFAULT FALSE NOT NULL,
    oral_test_done BOOLEAN DEFAULT FALSE NOT NULL,
    start_date DATE,
    end_date DATE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.syllabus_chapters ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Enable all for anon" ON public.syllabus_chapters;
CREATE POLICY "Enable all for anon" ON public.syllabus_chapters FOR ALL USING (true);
GRANT ALL ON TABLE public.syllabus_chapters TO anon, authenticated, service_role;





