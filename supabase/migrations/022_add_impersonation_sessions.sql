-- Create admin_impersonation_sessions table for secure impersonation
-- This replaces the previous metadata-only approach with proper session tracking

CREATE TABLE IF NOT EXISTS public.admin_impersonation_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  target_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT admin_impersonation_sessions_expires_check CHECK (expires_at > created_at)
);

-- Indexes for efficient lookups
CREATE INDEX IF NOT EXISTS idx_admin_impersonation_sessions_actor 
  ON public.admin_impersonation_sessions(actor_user_id);
CREATE INDEX IF NOT EXISTS idx_admin_impersonation_sessions_target 
  ON public.admin_impersonation_sessions(target_user_id);
CREATE INDEX IF NOT EXISTS idx_admin_impersonation_sessions_active 
  ON public.admin_impersonation_sessions(expires_at, revoked_at) 
  WHERE revoked_at IS NULL;

-- RLS policies
ALTER TABLE public.admin_impersonation_sessions ENABLE ROW LEVEL SECURITY;

-- Only admins can read sessions (for audit purposes)
CREATE POLICY admin_impersonation_sessions_admin_read 
  ON public.admin_impersonation_sessions
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users au
      WHERE au.user_id = auth.uid()
    )
  );

-- Only service role can insert (via Edge Functions)
CREATE POLICY admin_impersonation_sessions_service_insert 
  ON public.admin_impersonation_sessions
  FOR INSERT
  WITH CHECK (false); -- Edge Functions use service role, bypassing RLS

-- Only service role can update (for revocation)
CREATE POLICY admin_impersonation_sessions_service_update 
  ON public.admin_impersonation_sessions
  FOR UPDATE
  USING (false); -- Edge Functions use service role, bypassing RLS

-- Comments
COMMENT ON TABLE public.admin_impersonation_sessions IS 'Tracks admin impersonation sessions for security and audit';
COMMENT ON COLUMN public.admin_impersonation_sessions.actor_user_id IS 'Admin user who initiated impersonation';
COMMENT ON COLUMN public.admin_impersonation_sessions.target_user_id IS 'User being impersonated';
COMMENT ON COLUMN public.admin_impersonation_sessions.expires_at IS 'When the session expires (typically 15 minutes)';
COMMENT ON COLUMN public.admin_impersonation_sessions.revoked_at IS 'When the session was revoked (if applicable)';
