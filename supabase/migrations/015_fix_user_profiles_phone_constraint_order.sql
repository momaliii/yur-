-- Fix migration order: drop wrong constraint BEFORE normalizing phones
-- This avoids UPDATE failing due to the old (bad) CHECK constraint.

DO $$ BEGIN
  -- Drop any existing constraint first (could be wrong/over-escaped)
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'user_profiles_phone_e164_check'
      AND conrelid = 'public.user_profiles'::regclass
  ) THEN
    ALTER TABLE public.user_profiles
      DROP CONSTRAINT user_profiles_phone_e164_check;
  END IF;

  -- Trim whitespace (safe)
  UPDATE public.user_profiles
    SET phone = btrim(phone)
    WHERE phone IS NOT NULL
      AND phone <> btrim(phone);

  -- Normalize to +<digits> when we can safely do so
  UPDATE public.user_profiles
    SET phone = '+' || regexp_replace(phone, '\D', '', 'g')
    WHERE phone IS NOT NULL
      AND regexp_replace(phone, '\D', '', 'g') ~ '^[1-9]\d{7,14}$'
      AND phone <> ('+' || regexp_replace(phone, '\D', '', 'g'));

  -- Recreate the correct constraint (NOT VALID so existing odd rows won't block)
  ALTER TABLE public.user_profiles
    ADD CONSTRAINT user_profiles_phone_e164_check
    CHECK (phone ~ '^\+[1-9]\d{7,14}$') NOT VALID;
END $$;

