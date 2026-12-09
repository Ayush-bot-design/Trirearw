-- Migration 021: Add has_seen_welcome to users table
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS has_seen_welcome BOOLEAN DEFAULT FALSE;
