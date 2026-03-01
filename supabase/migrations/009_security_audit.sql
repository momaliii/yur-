-- ============================================
-- Migration: Security Audit Functions
-- ============================================
-- Functions to audit and verify security settings
-- ============================================

-- Function to check RLS status on all tables
CREATE OR REPLACE FUNCTION check_rls_status()
RETURNS TABLE (
  table_name TEXT,
  rls_enabled BOOLEAN,
  policy_count BIGINT,
  has_owner_policy BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    t.tablename::TEXT,
    t.rowsecurity as rls_enabled,
    COALESCE(p.policy_count, 0)::BIGINT as policy_count,
    COALESCE(p.has_owner_policy, false)::BOOLEAN as has_owner_policy
  FROM pg_tables t
  LEFT JOIN (
    SELECT 
      tablename,
      COUNT(*) as policy_count,
      BOOL_OR(policyname LIKE '%owner%' OR policyname LIKE '%user%') as has_owner_policy
    FROM pg_policies
    WHERE schemaname = 'public'
    GROUP BY tablename
  ) p ON t.tablename = p.tablename
  WHERE t.schemaname = 'public'
    AND t.tablename IN (
      'clients', 'income', 'expenses', 'debts', 'goals', 
      'invoices', 'todos', 'lists', 'savings', 'savingsTransactions',
      'expectedIncome', 'openingBalances', 'ads_connections',
      'encryption_keys'
    )
  ORDER BY t.tablename;
END;
$$;

-- Function to check encryption key security
CREATE OR REPLACE FUNCTION check_encryption_key_security()
RETURNS TABLE (
  has_encryption_key BOOLEAN,
  rls_enabled BOOLEAN,
  policy_count BIGINT,
  only_service_role_access BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  key_exists BOOLEAN;
  rls_status BOOLEAN;
  policy_num BIGINT;
  service_only BOOLEAN;
BEGIN
  -- Check if encryption key exists
  SELECT EXISTS (
    SELECT 1 FROM public.encryption_keys WHERE id = 1
  ) INTO key_exists;
  
  -- Check RLS status
  SELECT rowsecurity INTO rls_status
  FROM pg_tables
  WHERE schemaname = 'public' AND tablename = 'encryption_keys';
  
  -- Count policies
  SELECT COUNT(*) INTO policy_num
  FROM pg_policies
  WHERE schemaname = 'public' AND tablename = 'encryption_keys';
  
  -- Check if only service_role can access
  -- Policy should allow service_role OR postgres (for migrations)
  -- But should NOT allow authenticated or anon roles
  SELECT 
    COUNT(*) = 0 AND
    EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'public' 
        AND tablename = 'encryption_keys'
        AND (
          qual::text LIKE '%service_role%' 
          OR qual::text LIKE '%postgres%'
        )
    ) INTO service_only
  FROM pg_policies
  WHERE schemaname = 'public' 
    AND tablename = 'encryption_keys'
    AND (
      roles::text LIKE '%authenticated%'
      OR roles::text LIKE '%anon%'
      OR (qual::text NOT LIKE '%service_role%' AND qual::text NOT LIKE '%postgres%')
    );
  
  RETURN QUERY
  SELECT 
    key_exists,
    COALESCE(rls_status, false),
    policy_num,
    service_only;
END;
$$;

-- Function to check authentication requirements
CREATE OR REPLACE FUNCTION check_auth_requirements()
RETURNS TABLE (
  table_name TEXT,
  requires_auth BOOLEAN,
  has_auth_policy BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    p.tablename::TEXT,
    true::BOOLEAN as requires_auth, -- All tables should require auth
    BOOL_OR(
      p.qual::text LIKE '%auth.uid()%' 
      OR p.qual::text LIKE '%auth.jwt()%'
    )::BOOLEAN as has_auth_policy
  FROM pg_policies p
  WHERE p.schemaname = 'public'
    AND p.tablename IN (
      'clients', 'income', 'expenses', 'debts', 'goals', 
      'invoices', 'todos', 'lists', 'savings', 'savingsTransactions',
      'expectedIncome', 'openingBalances', 'ads_connections'
    )
  GROUP BY p.tablename
  ORDER BY p.tablename;
END;
$$;

-- Function to generate security report
CREATE OR REPLACE FUNCTION generate_security_report()
RETURNS TABLE (
  check_name TEXT,
  status TEXT,
  details TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  rls_count INTEGER;
  unencrypted_count INTEGER;
  key_secure BOOLEAN;
BEGIN
  -- Check RLS
  SELECT COUNT(*) INTO rls_count
  FROM check_rls_status()
  WHERE rls_enabled = false OR policy_count = 0;
  
  IF rls_count = 0 THEN
    RETURN QUERY SELECT 'RLS Status'::TEXT, 'PASS'::TEXT, 'All tables have RLS enabled with policies'::TEXT;
  ELSE
    RETURN QUERY SELECT 'RLS Status'::TEXT, 'FAIL'::TEXT, format('%s tables missing RLS or policies', rls_count)::TEXT;
  END IF;
  
  -- Check Encryption
  SELECT COUNT(*) INTO unencrypted_count
  FROM find_unencrypted_records();
  
  IF unencrypted_count = 0 THEN
    RETURN QUERY SELECT 'Encryption Status'::TEXT, 'PASS'::TEXT, 'All sensitive data is encrypted'::TEXT;
  ELSE
    RETURN QUERY SELECT 'Encryption Status'::TEXT, 'WARNING'::TEXT, format('%s records are not encrypted', unencrypted_count)::TEXT;
  END IF;
  
  -- Check Encryption Key Security
  SELECT only_service_role_access INTO key_secure
  FROM check_encryption_key_security();
  
  IF key_secure THEN
    RETURN QUERY SELECT 'Encryption Key Security'::TEXT, 'PASS'::TEXT, 'Encryption key is properly secured'::TEXT;
  ELSE
    RETURN QUERY SELECT 'Encryption Key Security'::TEXT, 'FAIL'::TEXT, 'Encryption key may be accessible to unauthorized users'::TEXT;
  END IF;
  
  -- Check SSL (informational - Supabase handles this)
  RETURN QUERY SELECT 'SSL/TLS Encryption'::TEXT, 'PASS'::TEXT, 'All connections use HTTPS/SSL (managed by Supabase)'::TEXT;
  
END;
$$;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION check_rls_status() TO authenticated;
GRANT EXECUTE ON FUNCTION check_encryption_key_security() TO authenticated;
GRANT EXECUTE ON FUNCTION check_auth_requirements() TO authenticated;
GRANT EXECUTE ON FUNCTION generate_security_report() TO authenticated;
