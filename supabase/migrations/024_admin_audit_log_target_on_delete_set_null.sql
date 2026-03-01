-- Allow deleting auth users that appear as targets in admin_audit_log
-- Without this, hard-deleting a user fails due to FK constraint.

DO $$
BEGIN
  -- Drop the existing FK if it exists (default name from Postgres/Supabase)
  IF EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'admin_audit_log_target_user_id_fkey'
  ) THEN
    ALTER TABLE public.admin_audit_log
      DROP CONSTRAINT admin_audit_log_target_user_id_fkey;
  END IF;

  -- Recreate FK with ON DELETE SET NULL
  ALTER TABLE public.admin_audit_log
    ADD CONSTRAINT admin_audit_log_target_user_id_fkey
    FOREIGN KEY (target_user_id)
    REFERENCES auth.users(id)
    ON DELETE SET NULL;
END $$;

