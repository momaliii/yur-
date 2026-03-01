-- Create admin_saved_segments table for saving filter presets
-- Admins can save and reuse filter combinations

CREATE TABLE IF NOT EXISTS public.admin_saved_segments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_admin_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  filters jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_admin_saved_segments_owner 
  ON public.admin_saved_segments(owner_admin_user_id);
CREATE INDEX IF NOT EXISTS idx_admin_saved_segments_created 
  ON public.admin_saved_segments(created_at DESC);

-- RLS policies
ALTER TABLE public.admin_saved_segments ENABLE ROW LEVEL SECURITY;

-- Admins can read their own segments
CREATE POLICY admin_saved_segments_owner_read 
  ON public.admin_saved_segments
  FOR SELECT
  USING (
    owner_admin_user_id = auth.uid() AND
    EXISTS (
      SELECT 1 FROM public.admin_users au
      WHERE au.user_id = auth.uid()
    )
  );

-- Admins can insert their own segments
CREATE POLICY admin_saved_segments_owner_insert 
  ON public.admin_saved_segments
  FOR INSERT
  WITH CHECK (
    owner_admin_user_id = auth.uid() AND
    EXISTS (
      SELECT 1 FROM public.admin_users au
      WHERE au.user_id = auth.uid()
    )
  );

-- Admins can update their own segments
CREATE POLICY admin_saved_segments_owner_update 
  ON public.admin_saved_segments
  FOR UPDATE
  USING (
    owner_admin_user_id = auth.uid() AND
    EXISTS (
      SELECT 1 FROM public.admin_users au
      WHERE au.user_id = auth.uid()
    )
  );

-- Admins can delete their own segments
CREATE POLICY admin_saved_segments_owner_delete 
  ON public.admin_saved_segments
  FOR DELETE
  USING (
    owner_admin_user_id = auth.uid() AND
    EXISTS (
      SELECT 1 FROM public.admin_users au
      WHERE au.user_id = auth.uid()
    )
  );

-- Comments
COMMENT ON TABLE public.admin_saved_segments IS 'Saved filter presets for admin user management';
COMMENT ON COLUMN public.admin_saved_segments.filters IS 'JSON object containing filter criteria (status, plan, date ranges, etc.)';
