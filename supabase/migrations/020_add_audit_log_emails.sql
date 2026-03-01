-- Add email columns to admin_audit_log to avoid N+1 queries
-- This migration adds actor_email and target_email columns and backfills existing data

-- Add columns (nullable for now, will be populated going forward)
ALTER TABLE public.admin_audit_log
  ADD COLUMN IF NOT EXISTS actor_email text,
  ADD COLUMN IF NOT EXISTS target_email text;

-- Create index for email searches
CREATE INDEX IF NOT EXISTS idx_admin_audit_log_actor_email ON public.admin_audit_log(actor_email);
CREATE INDEX IF NOT EXISTS idx_admin_audit_log_target_email ON public.admin_audit_log(target_email);

-- Backfill existing records (optional - can be slow on large tables)
-- This uses a function to safely get emails from auth.users
DO $$
DECLARE
  log_record RECORD;
  actor_email_val text;
  target_email_val text;
BEGIN
  -- Only backfill if there are records without emails
  FOR log_record IN 
    SELECT id, actor_user_id, target_user_id 
    FROM public.admin_audit_log 
    WHERE actor_email IS NULL OR (target_user_id IS NOT NULL AND target_email IS NULL)
    LIMIT 1000  -- Limit to avoid long-running migration
  LOOP
    -- Get actor email
    IF log_record.actor_user_id IS NOT NULL THEN
      SELECT email INTO actor_email_val
      FROM auth.users
      WHERE id = log_record.actor_user_id;
      
      UPDATE public.admin_audit_log
      SET actor_email = actor_email_val
      WHERE id = log_record.id AND actor_email IS NULL;
    END IF;
    
    -- Get target email
    IF log_record.target_user_id IS NOT NULL THEN
      SELECT email INTO target_email_val
      FROM auth.users
      WHERE id = log_record.target_user_id;
      
      UPDATE public.admin_audit_log
      SET target_email = target_email_val
      WHERE id = log_record.id AND target_email IS NULL;
    END IF;
  END LOOP;
END $$;

-- Comment on columns
COMMENT ON COLUMN public.admin_audit_log.actor_email IS 'Email of the admin user who performed the action (cached to avoid N+1 queries)';
COMMENT ON COLUMN public.admin_audit_log.target_email IS 'Email of the target user (if applicable, cached to avoid N+1 queries)';
