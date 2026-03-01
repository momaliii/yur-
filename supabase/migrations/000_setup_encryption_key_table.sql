-- ============================================
-- Migration: Setup encryption key storage table
-- ============================================
-- This migration creates a secure table to store the encryption key
-- for use with SQL Editor (when not using Edge Functions)
--
-- IMPORTANT: After running this, insert your encryption key:
-- INSERT INTO public.encryption_keys (encryption_key)
-- VALUES ('YOUR_ENCRYPTION_KEY_HERE')
-- ON CONFLICT (id) DO UPDATE SET encryption_key = EXCLUDED.encryption_key;
-- ============================================

-- Create table to store encryption key (single row, protected by RLS)
CREATE TABLE IF NOT EXISTS public.encryption_keys (
  id INTEGER PRIMARY KEY DEFAULT 1,
  encryption_key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT single_row CHECK (id = 1)
);

-- Enable RLS
ALTER TABLE public.encryption_keys ENABLE ROW LEVEL SECURITY;

-- Only service_role can access (regular users cannot read the key)
CREATE POLICY encryption_keys_service_only ON public.encryption_keys
  FOR ALL
  USING (
    -- Allow service_role
    (auth.jwt() ->> 'role') = 'service_role'
    OR
    -- Allow if running as database owner (for migrations)
    current_user = 'postgres'
  )
  WITH CHECK (
    (auth.jwt() ->> 'role') = 'service_role'
    OR
    current_user = 'postgres'
  );

-- Grant permissions (only to service_role and postgres)
GRANT SELECT, INSERT, UPDATE ON public.encryption_keys TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.encryption_keys TO postgres;

-- Explicitly revoke from authenticated and anon roles
REVOKE ALL ON public.encryption_keys FROM authenticated;
REVOKE ALL ON public.encryption_keys FROM anon;
REVOKE ALL ON public.encryption_keys FROM public;

-- Note: After running this migration, you need to insert your encryption key:
-- INSERT INTO public.encryption_keys (encryption_key)
-- VALUES ('your-encryption-key-here')
-- ON CONFLICT (id) DO UPDATE 
-- SET encryption_key = EXCLUDED.encryption_key, updated_at = NOW();
