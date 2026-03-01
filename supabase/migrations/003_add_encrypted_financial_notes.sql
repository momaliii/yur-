-- ============================================
-- Migration: Add encrypted columns for financial notes
-- ============================================
-- Adds encrypted columns for notes in income, expenses, and debts tables
-- Migrates existing data to encrypted format
-- ============================================

-- Drop existing function if it exists
DROP FUNCTION IF EXISTS migrate_encrypt_financial_notes(TEXT);

-- Add encrypted notes columns to income table
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
      AND table_name = 'income' 
      AND column_name = 'notes_encrypted'
  ) THEN
    ALTER TABLE public.income ADD COLUMN notes_encrypted TEXT;
    RAISE NOTICE 'Added notes_encrypted column to income table';
  END IF;
END $$;

-- Add encrypted notes columns to expenses table
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
      AND table_name = 'expenses' 
      AND column_name = 'notes_encrypted'
  ) THEN
    ALTER TABLE public.expenses ADD COLUMN notes_encrypted TEXT;
    RAISE NOTICE 'Added notes_encrypted column to expenses table';
  END IF;
END $$;

-- Add encrypted notes columns to debts table
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
      AND table_name = 'debts' 
      AND column_name = 'notes_encrypted'
  ) THEN
    ALTER TABLE public.debts ADD COLUMN notes_encrypted TEXT;
    RAISE NOTICE 'Added notes_encrypted column to debts table';
  END IF;
END $$;

-- Helper function to migrate financial notes with encryption key
-- If encryption_key_param is NULL, it will try to get it from encryption_keys table
CREATE OR REPLACE FUNCTION migrate_encrypt_financial_notes(encryption_key_param TEXT DEFAULT NULL)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  key_to_use TEXT;
  rec RECORD;
  encrypted_notes TEXT;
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

  -- Process income table
  FOR rec IN 
    SELECT id, notes
    FROM public.income
    WHERE notes IS NOT NULL AND notes != ''
  LOOP
    BEGIN
      -- Check if already encrypted
      IF NOT EXISTS (
        SELECT 1 FROM public.income 
        WHERE id = rec.id 
          AND notes_encrypted IS NOT NULL 
          AND notes_encrypted != ''
      ) THEN
        encrypted_notes := encrypt_data(rec.notes, key_to_use);
        
        UPDATE public.income
        SET notes_encrypted = encrypted_notes
        WHERE id = rec.id;
        
        updated_count := updated_count + 1;
        RAISE NOTICE 'Encrypted notes for income record %', rec.id;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'Error processing income record %: %', rec.id, SQLERRM;
    END;
  END LOOP;

  -- Process expenses table
  FOR rec IN 
    SELECT id, notes
    FROM public.expenses
    WHERE notes IS NOT NULL AND notes != ''
  LOOP
    BEGIN
      -- Check if already encrypted
      IF NOT EXISTS (
        SELECT 1 FROM public.expenses 
        WHERE id = rec.id 
          AND notes_encrypted IS NOT NULL 
          AND notes_encrypted != ''
      ) THEN
        encrypted_notes := encrypt_data(rec.notes, key_to_use);
        
        UPDATE public.expenses
        SET notes_encrypted = encrypted_notes
        WHERE id = rec.id;
        
        updated_count := updated_count + 1;
        RAISE NOTICE 'Encrypted notes for expense record %', rec.id;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'Error processing expense record %: %', rec.id, SQLERRM;
    END;
  END LOOP;

  -- Process debts table
  FOR rec IN 
    SELECT id, notes
    FROM public.debts
    WHERE notes IS NOT NULL AND notes != ''
  LOOP
    BEGIN
      -- Check if already encrypted
      IF NOT EXISTS (
        SELECT 1 FROM public.debts 
        WHERE id = rec.id 
          AND notes_encrypted IS NOT NULL 
          AND notes_encrypted != ''
      ) THEN
        encrypted_notes := encrypt_data(rec.notes, key_to_use);
        
        UPDATE public.debts
        SET notes_encrypted = encrypted_notes
        WHERE id = rec.id;
        
        updated_count := updated_count + 1;
        RAISE NOTICE 'Encrypted notes for debt record %', rec.id;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'Error processing debt record %: %', rec.id, SQLERRM;
    END;
  END LOOP;

  RAISE NOTICE 'Migration completed. Updated % record(s).', updated_count;
  RETURN updated_count;
END;
$$;

-- Create helper functions to get decrypted notes
CREATE OR REPLACE FUNCTION get_income_notes_decrypted_with_key(income_id BIGINT, encryption_key TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  encrypted_notes TEXT;
  decrypted_notes TEXT;
BEGIN
  SELECT notes_encrypted INTO encrypted_notes
  FROM public.income
  WHERE id = income_id;

  IF encrypted_notes IS NULL OR encrypted_notes = '' THEN
    RETURN NULL;
  END IF;

  decrypted_notes := decrypt_data(encrypted_notes, encryption_key);
  RETURN decrypted_notes;
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'Failed to decrypt notes for income %: %', income_id, SQLERRM;
    RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION get_expense_notes_decrypted_with_key(expense_id BIGINT, encryption_key TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  encrypted_notes TEXT;
  decrypted_notes TEXT;
BEGIN
  SELECT notes_encrypted INTO encrypted_notes
  FROM public.expenses
  WHERE id = expense_id;

  IF encrypted_notes IS NULL OR encrypted_notes = '' THEN
    RETURN NULL;
  END IF;

  decrypted_notes := decrypt_data(encrypted_notes, encryption_key);
  RETURN decrypted_notes;
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'Failed to decrypt notes for expense %: %', expense_id, SQLERRM;
    RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION get_debt_notes_decrypted_with_key(debt_id BIGINT, encryption_key TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  encrypted_notes TEXT;
  decrypted_notes TEXT;
BEGIN
  SELECT notes_encrypted INTO encrypted_notes
  FROM public.debts
  WHERE id = debt_id;

  IF encrypted_notes IS NULL OR encrypted_notes = '' THEN
    RETURN NULL;
  END IF;

  decrypted_notes := decrypt_data(encrypted_notes, encryption_key);
  RETURN decrypted_notes;
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'Failed to decrypt notes for debt %: %', debt_id, SQLERRM;
    RETURN NULL;
END;
$$;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION get_income_notes_decrypted_with_key(BIGINT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION get_expense_notes_decrypted_with_key(BIGINT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION get_debt_notes_decrypted_with_key(BIGINT, TEXT) TO authenticated;

-- Note: The original notes columns are kept for backward compatibility
-- You can remove them later after verifying everything works with encrypted columns
