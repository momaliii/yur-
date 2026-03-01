-- ============================================
-- Migration: Add encrypted columns for personal data
-- ============================================
-- Adds encrypted columns for email and phone in clients table
-- Migrates existing data to encrypted format
-- ============================================

-- Drop existing function if it exists
DROP FUNCTION IF EXISTS migrate_encrypt_personal_data(TEXT);

-- Add encrypted columns to clients table
DO $$ 
BEGIN
  -- Add email_encrypted column if it doesn't exist
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
      AND table_name = 'clients' 
      AND column_name = 'email_encrypted'
  ) THEN
    ALTER TABLE public.clients ADD COLUMN email_encrypted TEXT;
    RAISE NOTICE 'Added email_encrypted column';
  END IF;

  -- Add phone_encrypted column if it doesn't exist
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
      AND table_name = 'clients' 
      AND column_name = 'phone_encrypted'
  ) THEN
    ALTER TABLE public.clients ADD COLUMN phone_encrypted TEXT;
    RAISE NOTICE 'Added phone_encrypted column';
  END IF;
END $$;

-- Helper function to migrate personal data (email and phone) with encryption key
-- If encryption_key_param is NULL, it will try to get it from encryption_keys table
-- Note: For client names, use migrate_encrypt_client_names() function
CREATE OR REPLACE FUNCTION migrate_encrypt_personal_data(encryption_key_param TEXT DEFAULT NULL)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  key_to_use TEXT;
  rec RECORD;
  encrypted_email TEXT;
  encrypted_phone TEXT;
  updated_count INTEGER := 0;
BEGIN
  -- Get encryption key: use provided key or fetch from table
  IF encryption_key_param IS NOT NULL AND encryption_key_param != '' THEN
    key_to_use := encryption_key_param;
  ELSE
    SELECT ek.encryption_key INTO key_to_use
    FROM public.encryption_keys ek
    WHERE ek.id = 1
    LIMIT 1;
    
    IF key_to_use IS NULL OR key_to_use = '' THEN
      RAISE EXCEPTION 'Encryption key not found. Please provide encryption_key parameter or set it in encryption_keys table.';
    END IF;
  END IF;

  -- Process each row in clients table
  FOR rec IN 
    SELECT 
      id,
      email,
      phone
    FROM public.clients
    WHERE (email IS NOT NULL AND email != '') 
       OR (phone IS NOT NULL AND phone != '')
  LOOP
    BEGIN
      -- Encrypt email if it exists and not already encrypted
      IF rec.email IS NOT NULL AND rec.email != '' THEN
        -- Check if already encrypted (if email_encrypted is set, skip)
        IF NOT EXISTS (
          SELECT 1 FROM public.clients 
          WHERE id = rec.id 
            AND email_encrypted IS NOT NULL 
            AND email_encrypted != ''
        ) THEN
          encrypted_email := encrypt_data(rec.email, key_to_use);
          
          UPDATE public.clients
          SET email_encrypted = encrypted_email
          WHERE id = rec.id;
          
          updated_count := updated_count + 1;
          RAISE NOTICE 'Encrypted email for client %', rec.id;
        END IF;
      END IF;

      -- Encrypt phone if it exists and not already encrypted
      IF rec.phone IS NOT NULL AND rec.phone != '' THEN
        -- Check if already encrypted
        IF NOT EXISTS (
          SELECT 1 FROM public.clients 
          WHERE id = rec.id 
            AND phone_encrypted IS NOT NULL 
            AND phone_encrypted != ''
        ) THEN
          encrypted_phone := encrypt_data(rec.phone, key_to_use);
          
          UPDATE public.clients
          SET phone_encrypted = encrypted_phone
          WHERE id = rec.id;
          
          updated_count := updated_count + 1;
          RAISE NOTICE 'Encrypted phone for client %', rec.id;
        END IF;
      END IF;

    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'Error processing client %: %', rec.id, SQLERRM;
    END;
  END LOOP;

  RAISE NOTICE 'Migration completed. Updated % client(s).', updated_count;
  RETURN updated_count;
END;
$$;

-- Create helper functions to get decrypted email/phone
-- Note: These helper functions require the encryption key to be passed
-- They should be called from Edge Functions where the key is available
-- For direct SQL usage, use: get_client_email_decrypted_with_key(client_id, encryption_key)

CREATE OR REPLACE FUNCTION get_client_email_decrypted_with_key(client_id BIGINT, encryption_key TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  encrypted_email TEXT;
  decrypted_email TEXT;
BEGIN
  SELECT email_encrypted INTO encrypted_email
  FROM public.clients
  WHERE id = client_id;

  IF encrypted_email IS NULL OR encrypted_email = '' THEN
    RETURN NULL;
  END IF;

  decrypted_email := decrypt_data(encrypted_email, encryption_key);
  RETURN decrypted_email;
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'Failed to decrypt email for client %: %', client_id, SQLERRM;
    RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION get_client_phone_decrypted_with_key(client_id BIGINT, encryption_key TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  encrypted_phone TEXT;
  decrypted_phone TEXT;
BEGIN
  SELECT phone_encrypted INTO encrypted_phone
  FROM public.clients
  WHERE id = client_id;

  IF encrypted_phone IS NULL OR encrypted_phone = '' THEN
    RETURN NULL;
  END IF;

  decrypted_phone := decrypt_data(encrypted_phone, encryption_key);
  RETURN decrypted_phone;
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'Failed to decrypt phone for client %: %', client_id, SQLERRM;
    RETURN NULL;
END;
$$;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION get_client_email_decrypted_with_key(BIGINT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION get_client_phone_decrypted_with_key(BIGINT, TEXT) TO authenticated;

-- Note: The original email and phone columns are kept for backward compatibility
-- You can remove them later after verifying everything works with encrypted columns
