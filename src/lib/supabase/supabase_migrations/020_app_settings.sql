-- Migration 020: Create app_settings table for shared configurations
CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Enable RLS
ALTER TABLE app_settings ENABLE ROW LEVEL SECURITY;

-- Dynamic Policies (Assuming authenticated users can read/write settings for now, or refine based on role later)
CREATE POLICY "Allow authenticated users to read settings" ON app_settings
    FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY "Allow authenticated users to upsert settings" ON app_settings
    FOR ALL USING (auth.role() = 'authenticated');
