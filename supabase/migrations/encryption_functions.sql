-- ============================================
-- Encryption Functions using pgcrypto
-- ============================================
-- These functions use pgcrypto's pgp_sym_encrypt/pgp_sym_decrypt
-- for encrypting sensitive data at rest in the database.
--
-- IMPORTANT: Set encryption key in encryption_keys table before using these functions
-- Generate a strong key: openssl rand -base64 32
-- ============================================

-- Drop existing functions if they exist (to allow updates)
DROP FUNCTION IF EXISTS encrypt_data(TEXT, TEXT);
DROP FUNCTION IF EXISTS encrypt_data(TEXT);
DROP FUNCTION IF EXISTS decrypt_data(TEXT, TEXT);
DROP FUNCTION IF EXISTS decrypt_data(TEXT);
DROP FUNCTION IF EXISTS check_encryption_key(TEXT);

-- Function to encrypt data
-- Usage: SELECT encrypt_data('sensitive data', 'encryption_key');
-- Or: SELECT encrypt_data('sensitive data'); -- Uses key from encryption_keys table
CREATE OR REPLACE FUNCTION encrypt_data(data_to_encrypt TEXT, encryption_key_param TEXT DEFAULT NULL)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  key_to_use TEXT;
  encrypted_result BYTEA;
BEGIN
  -- Get encryption key: use provided key or fetch from table
  IF encryption_key_param IS NOT NULL AND encryption_key_param != '' THEN
    key_to_use := encryption_key_param;
  ELSE
    -- Try to get from encryption_keys table
    SELECT ek.encryption_key INTO key_to_use
    FROM public.encryption_keys ek
    WHERE ek.id = 1
    LIMIT 1;
    
    IF key_to_use IS NULL OR key_to_use = '' THEN
      RAISE EXCEPTION 'Encryption key not found. Please provide encryption_key parameter or set it in encryption_keys table.';
    END IF;
  END IF;
  
  IF data_to_encrypt IS NULL THEN
    RETURN NULL;
  END IF;
  
  -- Encrypt the data using pgp_sym_encrypt
  encrypted_result := pgp_sym_encrypt(
    data_to_encrypt,
    key_to_use,
    'compress-algo=1, cipher-algo=aes256'
  );
  
  -- Return as base64 encoded string for storage in text columns
  RETURN encode(encrypted_result, 'base64');
END;
$$;

-- Function to decrypt data
-- Usage: SELECT decrypt_data('encrypted_base64_string', 'encryption_key');
-- Or: SELECT decrypt_data('encrypted_base64_string'); -- Uses key from encryption_keys table
CREATE OR REPLACE FUNCTION decrypt_data(encrypted_data TEXT, encryption_key_param TEXT DEFAULT NULL)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  key_to_use TEXT;
  encrypted_bytes BYTEA;
  decrypted_result TEXT;
BEGIN
  -- Get encryption key: use provided key or fetch from table
  IF encryption_key_param IS NOT NULL AND encryption_key_param != '' THEN
    key_to_use := encryption_key_param;
  ELSE
    -- Try to get from encryption_keys table
    SELECT ek.encryption_key INTO key_to_use
    FROM public.encryption_keys ek
    WHERE ek.id = 1
    LIMIT 1;
    
    IF key_to_use IS NULL OR key_to_use = '' THEN
      RAISE EXCEPTION 'Encryption key not found. Please provide encryption_key parameter or set it in encryption_keys table.';
    END IF;
  END IF;
  
  IF encrypted_data IS NULL OR encrypted_data = '' THEN
    RETURN NULL;
  END IF;
  
  -- Decode base64 to bytes
  encrypted_bytes := decode(encrypted_data, 'base64');
  
  -- Decrypt the data
  decrypted_result := pgp_sym_decrypt(
    encrypted_bytes,
    key_to_use,
    'compress-algo=1, cipher-algo=aes256'
  );
  
  RETURN decrypted_result;
EXCEPTION
  WHEN OTHERS THEN
    -- If decryption fails (wrong key, corrupted data, etc.)
    RAISE EXCEPTION 'Failed to decrypt data: %', SQLERRM;
END;
$$;

-- Helper function to check if encryption key is valid
-- Usage: SELECT check_encryption_key('encryption_key');
CREATE OR REPLACE FUNCTION check_encryption_key(encryption_key TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN encryption_key IS NOT NULL AND encryption_key != '';
END;
$$;

-- Grant execute permissions to authenticated users
-- Note: We grant on both function signatures (with and without encryption_key_param)
GRANT EXECUTE ON FUNCTION encrypt_data(TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION decrypt_data(TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION check_encryption_key(TEXT) TO authenticated;

-- Note: These functions use SECURITY DEFINER to run with elevated privileges.
-- The encryption key should be passed from Edge Functions where Supabase Secrets
-- are accessible via Deno.env.get('ENCRYPTION_KEY').
-- The functions still respect RLS policies on tables.
