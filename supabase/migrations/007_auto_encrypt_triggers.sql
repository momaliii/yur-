-- ============================================
-- Migration: Auto-encrypt triggers for new data
-- ============================================
-- This migration creates triggers that automatically encrypt data
-- when new records are inserted or updated.
-- ============================================

-- Trigger function for clients table (name, email, phone)
CREATE OR REPLACE FUNCTION auto_encrypt_client_data()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  encryption_key_value TEXT;
BEGIN
  -- Get encryption key from table
  SELECT ek.encryption_key INTO encryption_key_value
  FROM public.encryption_keys ek
  WHERE ek.id = 1
  LIMIT 1;
  
  IF encryption_key_value IS NULL OR encryption_key_value = '' THEN
    RAISE WARNING 'Encryption key not found. Data will not be encrypted.';
    RETURN NEW;
  END IF;
  
  -- Encrypt name if provided and not already encrypted
  IF NEW.name IS NOT NULL AND NEW.name != '' THEN
    IF NEW.name_encrypted IS NULL OR NEW.name_encrypted = '' THEN
      NEW.name_encrypted := encrypt_data(NEW.name, encryption_key_value);
    END IF;
  END IF;
  
  -- Encrypt email if provided and not already encrypted
  IF NEW.email IS NOT NULL AND NEW.email != '' THEN
    IF NEW.email_encrypted IS NULL OR NEW.email_encrypted = '' THEN
      NEW.email_encrypted := encrypt_data(NEW.email, encryption_key_value);
    END IF;
  END IF;
  
  -- Encrypt phone if provided and not already encrypted
  IF NEW.phone IS NOT NULL AND NEW.phone != '' THEN
    IF NEW.phone_encrypted IS NULL OR NEW.phone_encrypted = '' THEN
      NEW.phone_encrypted := encrypt_data(NEW.phone, encryption_key_value);
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$;

-- Trigger function for income table (notes)
CREATE OR REPLACE FUNCTION auto_encrypt_income_notes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  encryption_key_value TEXT;
BEGIN
  -- Get encryption key from table
  SELECT ek.encryption_key INTO encryption_key_value
  FROM public.encryption_keys ek
  WHERE ek.id = 1
  LIMIT 1;
  
  IF encryption_key_value IS NULL OR encryption_key_value = '' THEN
    RAISE WARNING 'Encryption key not found. Data will not be encrypted.';
    RETURN NEW;
  END IF;
  
  -- Encrypt notes if provided and not already encrypted
  IF NEW.notes IS NOT NULL AND NEW.notes != '' THEN
    IF NEW.notes_encrypted IS NULL OR NEW.notes_encrypted = '' THEN
      NEW.notes_encrypted := encrypt_data(NEW.notes, encryption_key_value);
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$;

-- Trigger function for expenses table (notes)
CREATE OR REPLACE FUNCTION auto_encrypt_expense_notes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  encryption_key_value TEXT;
BEGIN
  -- Get encryption key from table
  SELECT ek.encryption_key INTO encryption_key_value
  FROM public.encryption_keys ek
  WHERE ek.id = 1
  LIMIT 1;
  
  IF encryption_key_value IS NULL OR encryption_key_value = '' THEN
    RAISE WARNING 'Encryption key not found. Data will not be encrypted.';
    RETURN NEW;
  END IF;
  
  -- Encrypt notes if provided and not already encrypted
  IF NEW.notes IS NOT NULL AND NEW.notes != '' THEN
    IF NEW.notes_encrypted IS NULL OR NEW.notes_encrypted = '' THEN
      NEW.notes_encrypted := encrypt_data(NEW.notes, encryption_key_value);
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$;

-- Trigger function for debts table (notes)
CREATE OR REPLACE FUNCTION auto_encrypt_debt_notes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  encryption_key_value TEXT;
BEGIN
  -- Get encryption key from table
  SELECT ek.encryption_key INTO encryption_key_value
  FROM public.encryption_keys ek
  WHERE ek.id = 1
  LIMIT 1;
  
  IF encryption_key_value IS NULL OR encryption_key_value = '' THEN
    RAISE WARNING 'Encryption key not found. Data will not be encrypted.';
    RETURN NEW;
  END IF;
  
  -- Encrypt notes if provided and not already encrypted
  IF NEW.notes IS NOT NULL AND NEW.notes != '' THEN
    IF NEW.notes_encrypted IS NULL OR NEW.notes_encrypted = '' THEN
      NEW.notes_encrypted := encrypt_data(NEW.notes, encryption_key_value);
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$;

-- Create triggers
DROP TRIGGER IF EXISTS trigger_auto_encrypt_client_data ON public.clients;
CREATE TRIGGER trigger_auto_encrypt_client_data
  BEFORE INSERT OR UPDATE ON public.clients
  FOR EACH ROW
  EXECUTE FUNCTION auto_encrypt_client_data();

DROP TRIGGER IF EXISTS trigger_auto_encrypt_income_notes ON public.income;
CREATE TRIGGER trigger_auto_encrypt_income_notes
  BEFORE INSERT OR UPDATE ON public.income
  FOR EACH ROW
  EXECUTE FUNCTION auto_encrypt_income_notes();

DROP TRIGGER IF EXISTS trigger_auto_encrypt_expense_notes ON public.expenses;
CREATE TRIGGER trigger_auto_encrypt_expense_notes
  BEFORE INSERT OR UPDATE ON public.expenses
  FOR EACH ROW
  EXECUTE FUNCTION auto_encrypt_expense_notes();

DROP TRIGGER IF EXISTS trigger_auto_encrypt_debt_notes ON public.debts;
CREATE TRIGGER trigger_auto_encrypt_debt_notes
  BEFORE INSERT OR UPDATE ON public.debts
  FOR EACH ROW
  EXECUTE FUNCTION auto_encrypt_debt_notes();

-- Note: OAuth tokens are handled in Edge Functions (facebook-oauth/index.ts)
-- They are encrypted before insertion, so no trigger is needed for ads_connections
