-- ============================================
-- Migration: Verify Encryption Status
-- ============================================
-- Helper functions and queries to verify encryption status
-- ============================================

-- Function to check encryption status for all tables
CREATE OR REPLACE FUNCTION check_encryption_status()
RETURNS TABLE (
  table_name TEXT,
  column_name TEXT,
  total_rows BIGINT,
  encrypted_rows BIGINT,
  unencrypted_rows BIGINT,
  encryption_percentage NUMERIC
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY
  WITH stats AS (
    -- Check ads_connections tokens
    SELECT 
      'ads_connections'::TEXT as tbl,
      'accessTokenEncrypted'::TEXT as col,
      COUNT(*)::BIGINT as total,
      COUNT("accessTokenEncrypted") FILTER (WHERE "accessTokenEncrypted" IS NOT NULL AND "accessTokenEncrypted" != '')::BIGINT as encrypted,
      COUNT(*) FILTER (WHERE "accessTokenEncrypted" IS NULL OR "accessTokenEncrypted" = '')::BIGINT as unencrypted
    FROM public.ads_connections
    WHERE "accessTokenEncrypted" IS NOT NULL OR "refreshTokenEncrypted" IS NOT NULL
    
    UNION ALL
    
    SELECT 
      'ads_connections'::TEXT,
      'refreshTokenEncrypted'::TEXT,
      COUNT(*)::BIGINT,
      COUNT("refreshTokenEncrypted") FILTER (WHERE "refreshTokenEncrypted" IS NOT NULL AND "refreshTokenEncrypted" != '')::BIGINT,
      COUNT(*) FILTER (WHERE "refreshTokenEncrypted" IS NULL OR "refreshTokenEncrypted" = '')::BIGINT
    FROM public.ads_connections
    WHERE "refreshTokenEncrypted" IS NOT NULL
    
    UNION ALL
    
    -- Check clients personal data
    SELECT 
      'clients'::TEXT,
      'name_encrypted'::TEXT,
      COUNT(*)::BIGINT,
      COUNT(name_encrypted) FILTER (WHERE name_encrypted IS NOT NULL AND name_encrypted != '')::BIGINT,
      COUNT(*) FILTER (WHERE name_encrypted IS NULL OR name_encrypted = '' AND name IS NOT NULL AND name != '')::BIGINT
    FROM public.clients
    
    UNION ALL
    
    SELECT 
      'clients'::TEXT,
      'email_encrypted'::TEXT,
      COUNT(*)::BIGINT,
      COUNT(email_encrypted) FILTER (WHERE email_encrypted IS NOT NULL AND email_encrypted != '')::BIGINT,
      COUNT(*) FILTER (WHERE email_encrypted IS NULL OR email_encrypted = '' AND email IS NOT NULL AND email != '')::BIGINT
    FROM public.clients
    
    UNION ALL
    
    SELECT 
      'clients'::TEXT,
      'phone_encrypted'::TEXT,
      COUNT(*)::BIGINT,
      COUNT(phone_encrypted) FILTER (WHERE phone_encrypted IS NOT NULL AND phone_encrypted != '')::BIGINT,
      COUNT(*) FILTER (WHERE phone_encrypted IS NULL OR phone_encrypted = '' AND phone IS NOT NULL AND phone != '')::BIGINT
    FROM public.clients
    
    UNION ALL
    
    -- Check financial notes
    SELECT 
      'income'::TEXT,
      'notes_encrypted'::TEXT,
      COUNT(*)::BIGINT,
      COUNT(notes_encrypted) FILTER (WHERE notes_encrypted IS NOT NULL AND notes_encrypted != '')::BIGINT,
      COUNT(*) FILTER (WHERE notes_encrypted IS NULL OR notes_encrypted = '' AND notes IS NOT NULL AND notes != '')::BIGINT
    FROM public.income
    
    UNION ALL
    
    SELECT 
      'expenses'::TEXT,
      'notes_encrypted'::TEXT,
      COUNT(*)::BIGINT,
      COUNT(notes_encrypted) FILTER (WHERE notes_encrypted IS NOT NULL AND notes_encrypted != '')::BIGINT,
      COUNT(*) FILTER (WHERE notes_encrypted IS NULL OR notes_encrypted = '' AND notes IS NOT NULL AND notes != '')::BIGINT
    FROM public.expenses
    
    UNION ALL
    
    SELECT 
      'debts'::TEXT,
      'notes_encrypted'::TEXT,
      COUNT(*)::BIGINT,
      COUNT(notes_encrypted) FILTER (WHERE notes_encrypted IS NOT NULL AND notes_encrypted != '')::BIGINT,
      COUNT(*) FILTER (WHERE notes_encrypted IS NULL OR notes_encrypted = '' AND notes IS NOT NULL AND notes != '')::BIGINT
    FROM public.debts
  )
  SELECT 
    s.tbl as table_name,
    s.col as column_name,
    s.total as total_rows,
    s.encrypted as encrypted_rows,
    s.unencrypted as unencrypted_rows,
    CASE 
      WHEN s.total > 0 THEN ROUND((s.encrypted::NUMERIC / s.total::NUMERIC) * 100, 2)
      ELSE 0
    END as encryption_percentage
  FROM stats s
  WHERE s.total > 0
  ORDER BY s.tbl, s.col;
END;
$$;

-- Function to find unencrypted records
CREATE OR REPLACE FUNCTION find_unencrypted_records()
RETURNS TABLE (
  table_name TEXT,
  record_id BIGINT,
  field_name TEXT,
  has_original_data BOOLEAN,
  has_encrypted_data BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY
  -- Unencrypted client names
  SELECT 
    'clients'::TEXT,
    c.id::BIGINT,
    'name'::TEXT,
    (c.name IS NOT NULL AND c.name != '')::BOOLEAN,
    (c.name_encrypted IS NOT NULL AND c.name_encrypted != '')::BOOLEAN
  FROM public.clients c
  WHERE (c.name IS NOT NULL AND c.name != '') 
    AND (c.name_encrypted IS NULL OR c.name_encrypted = '')
  
  UNION ALL
  
  -- Unencrypted client emails
  SELECT 
    'clients'::TEXT,
    c.id::BIGINT,
    'email'::TEXT,
    (c.email IS NOT NULL AND c.email != '')::BOOLEAN,
    (c.email_encrypted IS NOT NULL AND c.email_encrypted != '')::BOOLEAN
  FROM public.clients c
  WHERE (c.email IS NOT NULL AND c.email != '') 
    AND (c.email_encrypted IS NULL OR c.email_encrypted = '')
  
  UNION ALL
  
  -- Unencrypted client phones
  SELECT 
    'clients'::TEXT,
    c.id::BIGINT,
    'phone'::TEXT,
    (c.phone IS NOT NULL AND c.phone != '')::BOOLEAN,
    (c.phone_encrypted IS NOT NULL AND c.phone_encrypted != '')::BOOLEAN
  FROM public.clients c
  WHERE (c.phone IS NOT NULL AND c.phone != '') 
    AND (c.phone_encrypted IS NULL OR c.phone_encrypted = '')
  
  UNION ALL
  
  -- Unencrypted income notes
  SELECT 
    'income'::TEXT,
    i.id::BIGINT,
    'notes'::TEXT,
    (i.notes IS NOT NULL AND i.notes != '')::BOOLEAN,
    (i.notes_encrypted IS NOT NULL AND i.notes_encrypted != '')::BOOLEAN
  FROM public.income i
  WHERE (i.notes IS NOT NULL AND i.notes != '') 
    AND (i.notes_encrypted IS NULL OR i.notes_encrypted = '')
  
  UNION ALL
  
  -- Unencrypted expense notes
  SELECT 
    'expenses'::TEXT,
    e.id::BIGINT,
    'notes'::TEXT,
    (e.notes IS NOT NULL AND e.notes != '')::BOOLEAN,
    (e.notes_encrypted IS NOT NULL AND e.notes_encrypted != '')::BOOLEAN
  FROM public.expenses e
  WHERE (e.notes IS NOT NULL AND e.notes != '') 
    AND (e.notes_encrypted IS NULL OR e.notes_encrypted = '')
  
  UNION ALL
  
  -- Unencrypted debt notes
  SELECT 
    'debts'::TEXT,
    d.id::BIGINT,
    'notes'::TEXT,
    (d.notes IS NOT NULL AND d.notes != '')::BOOLEAN,
    (d.notes_encrypted IS NOT NULL AND d.notes_encrypted != '')::BOOLEAN
  FROM public.debts d
  WHERE (d.notes IS NOT NULL AND d.notes != '') 
    AND (d.notes_encrypted IS NULL OR d.notes_encrypted = '');
END;
$$;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION check_encryption_status() TO authenticated;
GRANT EXECUTE ON FUNCTION find_unencrypted_records() TO authenticated;
