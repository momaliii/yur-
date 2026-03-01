-- ============================================
-- Migration: Encrypt existing data in ads_connections
-- ============================================
-- This script migrates existing base64-encoded tokens to pgcrypto encryption
--
-- IMPORTANT: 
-- 1. Make sure ENCRYPTION_KEY is set in Supabase Secrets before running
-- 2. Backup your database before running this migration
-- 3. Test in a development environment first
-- ============================================

-- IMPORTANT: This migration requires the encryption key to be set in encryption_keys table
-- Or you can pass it as a parameter when calling the function

-- Drop existing function if it exists
DROP FUNCTION IF EXISTS migrate_encrypt_existing_tokens(TEXT);

-- Helper function to run migration with encryption key
-- If encryption_key_param is NULL, it will try to get it from encryption_keys table
CREATE OR REPLACE FUNCTION migrate_encrypt_existing_tokens(encryption_key_param TEXT DEFAULT NULL)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  key_to_use TEXT;
  rec RECORD;
  decrypted_token TEXT;
  encrypted_token TEXT;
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

  -- Process each row in ads_connections
  FOR rec IN 
    SELECT 
      id,
      "accessTokenEncrypted",
      "refreshTokenEncrypted"
    FROM public.ads_connections
    WHERE "accessTokenEncrypted" IS NOT NULL 
       OR "refreshTokenEncrypted" IS NOT NULL
  LOOP
    BEGIN
      -- Check if data is already encrypted with pgcrypto (starts with base64 pattern but longer)
      -- Base64 encoded pgcrypto output is typically much longer than simple base64
      -- Simple heuristic: if it's a valid base64 but looks like it might be old encoding, re-encrypt
      
      -- For accessTokenEncrypted
      IF rec."accessTokenEncrypted" IS NOT NULL THEN
        -- Try to decrypt with current key to see if it's already properly encrypted
        BEGIN
          decrypted_token := decrypt_data(rec."accessTokenEncrypted", key_to_use);
          -- If decryption succeeds, it's already encrypted - skip
          RAISE NOTICE 'Token % already encrypted, skipping', rec.id;
        EXCEPTION WHEN OTHERS THEN
          -- Decryption failed - might be old base64 encoding
          -- Try to decode as base64 and re-encrypt
        BEGIN
          -- Attempt to decode as base64 (old format)
          decrypted_token := convert_from(decode(rec."accessTokenEncrypted", 'base64'), 'UTF8');
          
          -- If that worked, it was base64 - now encrypt properly
            encrypted_token := encrypt_data(decrypted_token, key_to_use);
            
            UPDATE public.ads_connections
            SET "accessTokenEncrypted" = encrypted_token,
                "updatedAt" = now()
            WHERE id = rec.id;
            
            updated_count := updated_count + 1;
            RAISE NOTICE 'Re-encrypted accessToken for connection %', rec.id;
          EXCEPTION WHEN OTHERS THEN
            RAISE WARNING 'Could not process accessToken for connection %: %', rec.id, SQLERRM;
          END;
        END;
      END IF;

      -- For refreshTokenEncrypted
      IF rec."refreshTokenEncrypted" IS NOT NULL THEN
        BEGIN
          decrypted_token := decrypt_data(rec."refreshTokenEncrypted", key_to_use);
          -- If decryption succeeds, it's already encrypted - skip
          RAISE NOTICE 'RefreshToken % already encrypted, skipping', rec.id;
        EXCEPTION WHEN OTHERS THEN
          -- Decryption failed - might be old base64 encoding
          BEGIN
            -- Attempt to decode as base64 (old format)
            decrypted_token := convert_from(decode(rec."refreshTokenEncrypted", 'base64'), 'UTF8');
            
            -- If that worked, it was base64 - now encrypt properly
            encrypted_token := encrypt_data(decrypted_token, key_to_use);
            
            UPDATE public.ads_connections
            SET "refreshTokenEncrypted" = encrypted_token,
                "updatedAt" = now()
            WHERE id = rec.id;
            
            updated_count := updated_count + 1;
            RAISE NOTICE 'Re-encrypted refreshToken for connection %', rec.id;
          EXCEPTION WHEN OTHERS THEN
            RAISE WARNING 'Could not process refreshToken for connection %: %', rec.id, SQLERRM;
          END;
        END;
      END IF;

    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'Error processing connection %: %', rec.id, SQLERRM;
    END;
  END LOOP;

  RAISE NOTICE 'Migration completed. Updated % connection(s).', updated_count;
  RETURN updated_count;
END;
$$;

-- Direct migration (requires manual key input - use the function above instead)
-- DO $$
-- DECLARE
--   encryption_key TEXT := 'YOUR_ENCRYPTION_KEY_HERE'; -- Replace with your key
--   result INTEGER;
-- BEGIN
--   result := migrate_encrypt_existing_tokens(encryption_key);
--   RAISE NOTICE 'Migration completed. Updated % connection(s).', result;
-- END;
-- $$;

-- Note: This migration is idempotent - it can be run multiple times safely
-- It will skip tokens that are already properly encrypted
