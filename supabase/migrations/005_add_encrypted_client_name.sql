-- ============================================
-- Migration: Add encrypted column for client name
-- ============================================
-- Adds encrypted column for name in clients table
-- Migrates existing data to encrypted format
-- ============================================

-- Drop existing function if it exists
DROP FUNCTION IF EXISTS migrate_encrypt_client_names(TEXT);

-- Add encrypted name column to clients table
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
      AND table_name = 'clients' 
      AND column_name = 'name_encrypted'
  ) THEN
    ALTER TABLE public.clients ADD COLUMN name_encrypted TEXT;
    RAISE NOTICE 'Added name_encrypted column to clients table';
  END IF;
END $$;

-- Helper function to migrate client names with encryption key
-- If encryption_key_param is NULL, it will try to get it from encryption_keys table
CREATE OR REPLACE FUNCTION migrate_encrypt_client_names(encryption_key_param TEXT DEFAULT NULL)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  key_to_use TEXT;
  rec RECORD;
  encrypted_name TEXT;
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
      name
    FROM public.clients
    WHERE name IS NOT NULL AND name != ''
  LOOP
    BEGIN
      -- Encrypt name if it exists and not already encrypted
      IF rec.name IS NOT NULL AND rec.name != '' THEN
        -- Check if already encrypted (if name_encrypted is set, skip)
        IF NOT EXISTS (
          SELECT 1 FROM public.clients 
          WHERE id = rec.id 
            AND name_encrypted IS NOT NULL 
            AND name_encrypted != ''
        ) THEN
          encrypted_name := encrypt_data(rec.name, key_to_use);
          
          UPDATE public.clients
          SET name_encrypted = encrypted_name
          WHERE id = rec.id;
          
          updated_count := updated_count + 1;
          RAISE NOTICE 'Encrypted name for client %', rec.id;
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

-- Create helper function to get decrypted name
CREATE OR REPLACE FUNCTION get_client_name_decrypted_with_key(client_id BIGINT, encryption_key TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  encrypted_name TEXT;
  decrypted_name TEXT;
BEGIN
  SELECT name_encrypted INTO encrypted_name
  FROM public.clients
  WHERE id = client_id;

  IF encrypted_name IS NULL OR encrypted_name = '' THEN
    RETURN NULL;
  END IF;

  decrypted_name := decrypt_data(encrypted_name, encryption_key);
  RETURN decrypted_name;
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'Failed to decrypt name for client %: %', client_id, SQLERRM;
    RETURN NULL;
END;
$$;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION get_client_name_decrypted_with_key(BIGINT, TEXT) TO authenticated;

-- Note: The original name column is kept for backward compatibility
-- You can remove it later after verifying everything works with encrypted column
