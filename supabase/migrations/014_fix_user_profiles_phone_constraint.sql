-- Fix phone E.164 CHECK constraint regex
-- Previous version used an over-escaped regex and rejected valid values like +201012345678.

DO $$ BEGIN
  -- Drop the existing constraint (wrong regex) if present
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'user_profiles_phone_e164_check'
      AND conrelid = 'public.user_profiles'::regclass
  ) THEN
    ALTER TABLE public.user_profiles
      DROP CONSTRAINT user_profiles_phone_e164_check;
  END IF;

  -- Normalize any row that can be safely converted to +<digits>
  -- (now safe because the wrong constraint is removed)
  UPDATE public.user_profiles
    SET phone = '+' || regexp_replace(phone, '\D', '', 'g')
    WHERE phone IS NOT NULL
      AND regexp_replace(phone, '\D', '', 'g') ~ '^[1-9]\d{7,14}$'
      AND phone <> ('+' || regexp_replace(phone, '\D', '', 'g'));

  -- Recreate with correct E.164 regex
  ALTER TABLE public.user_profiles
    ADD CONSTRAINT user_profiles_phone_e164_check
    CHECK (phone ~ '^\+[1-9]\d{7,14}$') NOT VALID;
END $$;

