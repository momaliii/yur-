-- ============================================
-- Migration: Auto-encrypt triggers for new data
-- ============================================
-- This migration creates triggers that automatically encrypt data
-- when new records are inserted or updated.
--
-- IMPORTANT: These triggers require the encryption key to be passed
-- via Edge Functions. They use RPC calls to encrypt_data function.
-- ============================================

-- Note: Since we can't access Supabase Secrets directly in SQL triggers,
-- we'll create helper functions that can be called from Edge Functions.
-- For automatic encryption, you should handle it in your Edge Functions code.

-- Alternative: Create a function that accepts encryption key as parameter
-- This can be called from Edge Functions when inserting/updating data

-- Function to insert client with automatic encryption
CREATE OR REPLACE FUNCTION insert_client_with_encryption(
  client_name TEXT,
  client_email TEXT DEFAULT NULL,
  client_phone TEXT DEFAULT NULL,
  client_payment_model TEXT DEFAULT NULL,
  client_fixed_amount DOUBLE PRECISION DEFAULT NULL,
  client_ad_spend_percentage DOUBLE PRECISION DEFAULT NULL,
  client_subcontractor_cost DOUBLE PRECISION DEFAULT NULL,
  client_currency TEXT DEFAULT NULL,
  client_services JSONB DEFAULT NULL,
  client_rating INTEGER DEFAULT NULL,
  client_risk_level TEXT DEFAULT NULL,
  client_status TEXT DEFAULT NULL,
  client_notes TEXT DEFAULT NULL,
  encryption_key TEXT
)
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  new_id BIGINT;
  encrypted_email TEXT;
  encrypted_phone TEXT;
BEGIN
  -- Encrypt email if provided
  IF client_email IS NOT NULL AND client_email != '' THEN
    encrypted_email := encrypt_data(client_email, encryption_key);
  END IF;

  -- Encrypt phone if provided
  IF client_phone IS NOT NULL AND client_phone != '' THEN
    encrypted_phone := encrypt_data(client_phone, encryption_key);
  END IF;

  -- Insert client with encrypted data
  INSERT INTO clients (
    name, email, phone,
    email_encrypted, phone_encrypted,
    "paymentModel", "fixedAmount", "adSpendPercentage",
    "subcontractorCost", currency, services,
    rating, "riskLevel", status, notes
  )
  VALUES (
    client_name, client_email, client_phone,
    encrypted_email, encrypted_phone,
    client_payment_model, client_fixed_amount, client_ad_spend_percentage,
    client_subcontractor_cost, client_currency, client_services,
    client_rating, client_risk_level, client_status, client_notes
  )
  RETURNING id INTO new_id;

  RETURN new_id;
END;
$$;

-- Function to update client with automatic encryption
CREATE OR REPLACE FUNCTION update_client_with_encryption(
  client_id BIGINT,
  client_name TEXT DEFAULT NULL,
  client_email TEXT DEFAULT NULL,
  client_phone TEXT DEFAULT NULL,
  client_payment_model TEXT DEFAULT NULL,
  client_fixed_amount DOUBLE PRECISION DEFAULT NULL,
  client_ad_spend_percentage DOUBLE PRECISION DEFAULT NULL,
  client_subcontractor_cost DOUBLE PRECISION DEFAULT NULL,
  client_currency TEXT DEFAULT NULL,
  client_services JSONB DEFAULT NULL,
  client_rating INTEGER DEFAULT NULL,
  client_risk_level TEXT DEFAULT NULL,
  client_status TEXT DEFAULT NULL,
  client_notes TEXT DEFAULT NULL,
  encryption_key TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  encrypted_email TEXT;
  encrypted_phone TEXT;
  update_data JSONB := '{}'::JSONB;
BEGIN
  -- Build update object
  IF client_name IS NOT NULL THEN
    update_data := update_data || jsonb_build_object('name', client_name);
  END IF;

  IF client_email IS NOT NULL THEN
    encrypted_email := encrypt_data(client_email, encryption_key);
    update_data := update_data || jsonb_build_object('email', client_email);
    update_data := update_data || jsonb_build_object('email_encrypted', encrypted_email);
  END IF;

  IF client_phone IS NOT NULL THEN
    encrypted_phone := encrypt_data(client_phone, encryption_key);
    update_data := update_data || jsonb_build_object('phone', client_phone);
    update_data := update_data || jsonb_build_object('phone_encrypted', encrypted_phone);
  END IF;

  -- Add other fields if provided
  IF client_payment_model IS NOT NULL THEN
    update_data := update_data || jsonb_build_object('paymentModel', client_payment_model);
  END IF;
  -- ... add other fields as needed

  -- Update client
  UPDATE clients
  SET 
    name = COALESCE(client_name, name),
    email = COALESCE(client_email, email),
    phone = COALESCE(client_phone, phone),
    email_encrypted = COALESCE(encrypted_email, email_encrypted),
    phone_encrypted = COALESCE(encrypted_phone, phone_encrypted),
    "paymentModel" = COALESCE(client_payment_model, "paymentModel"),
    "fixedAmount" = COALESCE(client_fixed_amount, "fixedAmount"),
    "adSpendPercentage" = COALESCE(client_ad_spend_percentage, "adSpendPercentage"),
    "subcontractorCost" = COALESCE(client_subcontractor_cost, "subcontractorCost"),
    currency = COALESCE(client_currency, currency),
    services = COALESCE(client_services, services),
    rating = COALESCE(client_rating, rating),
    "riskLevel" = COALESCE(client_risk_level, "riskLevel"),
    status = COALESCE(client_status, status),
    notes = COALESCE(client_notes, notes)
  WHERE id = client_id;

  RETURN FOUND;
END;
$$;

-- Function to insert income with encrypted notes
CREATE OR REPLACE FUNCTION insert_income_with_encryption(
  income_client_id BIGINT DEFAULT NULL,
  income_amount DOUBLE PRECISION DEFAULT NULL,
  income_net_amount DOUBLE PRECISION DEFAULT NULL,
  income_currency TEXT DEFAULT NULL,
  income_payment_method TEXT DEFAULT NULL,
  income_fee_percentage DOUBLE PRECISION DEFAULT NULL,
  income_received_date TEXT DEFAULT NULL,
  income_expected_income_id BIGINT DEFAULT NULL,
  income_is_deposit BOOLEAN DEFAULT NULL,
  income_is_fixed_portion_only BOOLEAN DEFAULT NULL,
  income_tax_category TEXT DEFAULT NULL,
  income_is_taxable BOOLEAN DEFAULT NULL,
  income_tax_rate DOUBLE PRECISION DEFAULT NULL,
  income_notes TEXT DEFAULT NULL,
  income_ad_spend DOUBLE PRECISION DEFAULT NULL,
  income_project_name TEXT DEFAULT NULL,
  encryption_key TEXT
)
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  new_id BIGINT;
  encrypted_notes TEXT;
BEGIN
  -- Encrypt notes if provided
  IF income_notes IS NOT NULL AND income_notes != '' THEN
    encrypted_notes := encrypt_data(income_notes, encryption_key);
  END IF;

  INSERT INTO income (
    "clientId", amount, "netAmount", currency, "paymentMethod",
    "feePercentage", "receivedDate", "expectedIncomeId",
    "isDeposit", "isFixedPortionOnly", "taxCategory",
    "isTaxable", "taxRate", notes, notes_encrypted,
    "adSpend", "projectName"
  )
  VALUES (
    income_client_id, income_amount, income_net_amount, income_currency, income_payment_method,
    income_fee_percentage, income_received_date, income_expected_income_id,
    income_is_deposit, income_is_fixed_portion_only, income_tax_category,
    income_is_taxable, income_tax_rate, income_notes, encrypted_notes,
    income_ad_spend, income_project_name
  )
  RETURNING id INTO new_id;

  RETURN new_id;
END;
$$;

-- Similar functions for expenses and debts...

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION insert_client_with_encryption(TEXT, TEXT, TEXT, TEXT, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, TEXT, JSONB, INTEGER, TEXT, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION update_client_with_encryption(BIGINT, TEXT, TEXT, TEXT, TEXT, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, TEXT, JSONB, INTEGER, TEXT, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION insert_income_with_encryption(BIGINT, DOUBLE PRECISION, DOUBLE PRECISION, TEXT, TEXT, DOUBLE PRECISION, TEXT, BIGINT, BOOLEAN, BOOLEAN, TEXT, BOOLEAN, DOUBLE PRECISION, TEXT, DOUBLE PRECISION, TEXT, TEXT) TO authenticated;

-- Note: These functions require the encryption key to be passed from Edge Functions
-- where it's available via Deno.env.get('ENCRYPTION_KEY')
