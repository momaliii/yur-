-- ============================================
-- Migration: Fix encryption key security
-- ============================================
-- Ensures encryption_keys table is only accessible by service_role
-- ============================================

-- Drop existing policies
DROP POLICY IF EXISTS encryption_keys_service_only ON public.encryption_keys;

-- Create strict policy: only service_role and postgres can access
CREATE POLICY encryption_keys_service_only ON public.encryption_keys
  FOR ALL
  USING (
    -- Only allow service_role
    (auth.jwt() ->> 'role') = 'service_role'
    OR
    -- Allow postgres for migrations (database owner)
    current_user = 'postgres'
  )
  WITH CHECK (
    (auth.jwt() ->> 'role') = 'service_role'
    OR
    current_user = 'postgres'
  );

-- Revoke all permissions from authenticated and anon roles
REVOKE ALL ON public.encryption_keys FROM authenticated;
REVOKE ALL ON public.encryption_keys FROM anon;
REVOKE ALL ON public.encryption_keys FROM public;

-- Grant only to service_role and postgres
GRANT SELECT, INSERT, UPDATE ON public.encryption_keys TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.encryption_keys TO postgres;

-- Verify: This query should return 0 rows (no access for authenticated users)
-- SELECT * FROM public.encryption_keys; -- Should fail for authenticated users
