-- Add user_profiles table for onboarding and segmentation data
-- This table stores phone, job title, role, referral source, and onboarding status

CREATE TABLE IF NOT EXISTS public.user_profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  phone text NOT NULL,
  job_title text,
  primary_role text, -- 'media_buyer', 'marketer', 'content_creator', 'graphic_designer', 'agency_owner', 'freelancer', 'other'
  referral_source text, -- 'facebook', 'tiktok', 'google', 'friend', 'youtube', 'community', 'other'
  referral_source_other text,
  onboarding_completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Enforce E.164 phone format at DB level
DO $$ BEGIN
  -- Best-effort normalization of existing rows before adding constraint.
  -- This converts common stored forms into +<digits> when possible.
  --
  -- Examples:
  --   "+20 10-1234-5678" -> "+201012345678"
  --   "201012345678"     -> "+201012345678"
  --
  -- NOTE: If someone stored a local/national format (e.g. starts with 0),
  -- we cannot infer the country code safely. Those rows will remain invalid.
  UPDATE public.user_profiles
    SET phone = '+' || regexp_replace(phone, '\\D', '', 'g')
    WHERE phone IS NOT NULL
      AND regexp_replace(phone, '\\D', '', 'g') ~ '^[1-9]\\d{7,14}$'
      AND phone <> ('+' || regexp_replace(phone, '\\D', '', 'g'));

  -- Add constraint as NOT VALID so existing bad historical rows won't fail
  -- the migration, while new inserts/updates are enforced immediately.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'user_profiles_phone_e164_check'
  ) THEN
    ALTER TABLE public.user_profiles
      ADD CONSTRAINT user_profiles_phone_e164_check
      CHECK (phone ~ '^\+[1-9]\d{7,14}$') NOT VALID;
  END IF;
END $$;

-- Create index for common queries
CREATE INDEX IF NOT EXISTS idx_user_profiles_primary_role ON public.user_profiles(primary_role);
CREATE INDEX IF NOT EXISTS idx_user_profiles_referral_source ON public.user_profiles(referral_source);
CREATE INDEX IF NOT EXISTS idx_user_profiles_onboarding_completed ON public.user_profiles(onboarding_completed_at);

-- Enable RLS
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;

-- RLS Policies: users can only read/insert/update their own profile
DO $$ BEGIN
  -- Select: users can read their own profile
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE schemaname = 'public' 
    AND tablename = 'user_profiles' 
    AND policyname = 'user_profiles_self_select'
  ) THEN
    CREATE POLICY user_profiles_self_select
      ON public.user_profiles
      FOR SELECT
      USING (user_id = auth.uid());
  END IF;

  -- Insert: users can insert their own profile
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE schemaname = 'public' 
    AND tablename = 'user_profiles' 
    AND policyname = 'user_profiles_self_insert'
  ) THEN
    CREATE POLICY user_profiles_self_insert
      ON public.user_profiles
      FOR INSERT
      WITH CHECK (user_id = auth.uid());
  END IF;

  -- Update: users can update their own profile
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE schemaname = 'public' 
    AND tablename = 'user_profiles' 
    AND policyname = 'user_profiles_self_update'
  ) THEN
    CREATE POLICY user_profiles_self_update
      ON public.user_profiles
      FOR UPDATE
      USING (user_id = auth.uid())
      WITH CHECK (user_id = auth.uid());
  END IF;

  -- Admin can read all profiles (for insights)
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE schemaname = 'public' 
    AND tablename = 'user_profiles' 
    AND policyname = 'user_profiles_admin_select_all'
  ) THEN
    CREATE POLICY user_profiles_admin_select_all
      ON public.user_profiles
      FOR SELECT
      USING (
        EXISTS (
          SELECT 1 FROM public.admin_users au 
          WHERE au.user_id = auth.uid()
        )
      );
  END IF;
END $$;

-- Create function to automatically update updated_at timestamp
CREATE OR REPLACE FUNCTION update_user_profiles_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger to update updated_at on row update
DROP TRIGGER IF EXISTS trigger_update_user_profiles_updated_at ON public.user_profiles;
CREATE TRIGGER trigger_update_user_profiles_updated_at
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW
  EXECUTE FUNCTION update_user_profiles_updated_at();
