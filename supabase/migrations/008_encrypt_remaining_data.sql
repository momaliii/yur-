-- ============================================
-- Migration: Encrypt all remaining unencrypted data
-- ============================================
-- This script encrypts all remaining unencrypted data
-- Run this after checking encryption status
-- ============================================

-- Function to encrypt all remaining client data
CREATE OR REPLACE FUNCTION encrypt_all_remaining_data()
RETURNS TABLE (
  table_name TEXT,
  field_name TEXT,
  encrypted_count INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  key_to_use TEXT;
  count_result INTEGER;
BEGIN
  -- Get encryption key
  SELECT ek.encryption_key INTO key_to_use
  FROM public.encryption_keys ek
  WHERE ek.id = 1
  LIMIT 1;
  
  IF key_to_use IS NULL OR key_to_use = '' THEN
    RAISE EXCEPTION 'Encryption key not found. Please set it in encryption_keys table.';
  END IF;

  -- Encrypt remaining client emails
  UPDATE public.clients
  SET email_encrypted = encrypt_data(email, key_to_use)
  WHERE email IS NOT NULL 
    AND email != ''
    AND (email_encrypted IS NULL OR email_encrypted = '');
  
  GET DIAGNOSTICS count_result = ROW_COUNT;
  table_name := 'clients';
  field_name := 'email';
  encrypted_count := count_result;
  RETURN NEXT;

  -- Encrypt remaining client phones
  UPDATE public.clients
  SET phone_encrypted = encrypt_data(phone, key_to_use)
  WHERE phone IS NOT NULL 
    AND phone != ''
    AND (phone_encrypted IS NULL OR phone_encrypted = '');
  
  GET DIAGNOSTICS count_result = ROW_COUNT;
  table_name := 'clients';
  field_name := 'phone';
  encrypted_count := count_result;
  RETURN NEXT;

  -- Encrypt remaining income notes
  UPDATE public.income
  SET notes_encrypted = encrypt_data(notes, key_to_use)
  WHERE notes IS NOT NULL 
    AND notes != ''
    AND (notes_encrypted IS NULL OR notes_encrypted = '');
  
  GET DIAGNOSTICS count_result = ROW_COUNT;
  table_name := 'income';
  field_name := 'notes';
  encrypted_count := count_result;
  RETURN NEXT;

  -- Encrypt remaining expense notes
  UPDATE public.expenses
  SET notes_encrypted = encrypt_data(notes, key_to_use)
  WHERE notes IS NOT NULL 
    AND notes != ''
    AND (notes_encrypted IS NULL OR notes_encrypted = '');
  
  GET DIAGNOSTICS count_result = ROW_COUNT;
  table_name := 'expenses';
  field_name := 'notes';
  encrypted_count := count_result;
  RETURN NEXT;

  -- Encrypt remaining debt notes
  UPDATE public.debts
  SET notes_encrypted = encrypt_data(notes, key_to_use)
  WHERE notes IS NOT NULL 
    AND notes != ''
    AND (notes_encrypted IS NULL OR notes_encrypted = '');
  
  GET DIAGNOSTICS count_result = ROW_COUNT;
  table_name := 'debts';
  field_name := 'notes';
  encrypted_count := count_result;
  RETURN NEXT;

END;
$$;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION encrypt_all_remaining_data() TO authenticated;
