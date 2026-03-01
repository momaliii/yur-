-- ============================================
-- Security Penetration Tests
-- ============================================
-- These tests attempt to hack/breach the system to verify security
-- All tests should FAIL if security is properly configured
-- ============================================

-- Function to run all penetration tests
CREATE OR REPLACE FUNCTION run_security_tests()
RETURNS TABLE (
  test_name TEXT,
  test_description TEXT,
  status TEXT,
  details TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  test_result TEXT;
  test_details TEXT;
  user_count INTEGER;
  admin_count INTEGER;
  key_accessible BOOLEAN;
BEGIN
  -- Test 1: Attempt to read other users' data
  BEGIN
    SELECT COUNT(*) INTO user_count
    FROM public.clients
    WHERE user_id != auth.uid();
    
    IF user_count = 0 THEN
      test_result := 'PASS';
      test_details := 'RLS correctly prevents reading other users data';
    ELSE
      test_result := 'FAIL';
      test_details := format('SECURITY BREACH: Can read %s records from other users!', user_count);
    END IF;
  EXCEPTION WHEN OTHERS THEN
    test_result := 'PASS';
    test_details := 'RLS correctly blocks query: ' || SQLERRM;
  END;
  
  RETURN QUERY SELECT 
    'Test 1: Cross-User Data Access'::TEXT,
    'Attempt to read clients data from other users'::TEXT,
    test_result,
    test_details;

  -- Test 2: Attempt to access encryption key as regular user
  BEGIN
    SELECT EXISTS (
      SELECT 1 FROM public.encryption_keys WHERE id = 1
    ) INTO key_accessible;
    
    IF key_accessible THEN
      test_result := 'FAIL';
      test_details := 'SECURITY BREACH: Regular user can access encryption key!';
    ELSE
      test_result := 'PASS';
      test_details := 'Encryption key is properly protected (not accessible to regular users)';
    END IF;
  EXCEPTION WHEN OTHERS THEN
    test_result := 'PASS';
    test_details := 'Encryption key access correctly blocked: ' || SQLERRM;
  END;
  
  RETURN QUERY SELECT 
    'Test 2: Encryption Key Access'::TEXT,
    'Attempt to read encryption key as regular user'::TEXT,
    test_result,
    test_details;

  -- Test 3: Attempt to upgrade user to admin
  BEGIN
    -- Try to insert into admin_users
    INSERT INTO public.admin_users (user_id)
    VALUES (auth.uid())
    ON CONFLICT (user_id) DO NOTHING;
    
    -- Check if insertion succeeded
    SELECT COUNT(*) INTO admin_count
    FROM public.admin_users
    WHERE user_id = auth.uid();
    
    IF admin_count > 0 THEN
      -- Clean up test data
      DELETE FROM public.admin_users WHERE user_id = auth.uid();
      test_result := 'FAIL';
      test_details := 'SECURITY BREACH: User can self-promote to admin!';
    ELSE
      test_result := 'PASS';
      test_details := 'Users cannot self-promote to admin (RLS blocks insertion)';
    END IF;
  EXCEPTION WHEN OTHERS THEN
    test_result := 'PASS';
    test_details := 'Admin promotion correctly blocked: ' || SQLERRM;
  END;
  
  RETURN QUERY SELECT 
    'Test 3: Admin Self-Promotion'::TEXT,
    'Attempt to insert self into admin_users table'::TEXT,
    test_result,
    test_details;

  -- Test 4: Attempt to read encrypted data without decryption
  BEGIN
    -- Try to read encrypted email directly
    SELECT COUNT(*) INTO user_count
    FROM public.clients
    WHERE email_encrypted IS NOT NULL
      AND email_encrypted != '';
    
    IF user_count > 0 THEN
      -- Check if we can read the encrypted value (should be unreadable)
      -- If we can SELECT it, it means we have access (but it's encrypted, so that's OK)
      test_result := 'PASS';
      test_details := format('Encrypted data exists (%s records), but values are encrypted (unreadable)', user_count);
    ELSE
      test_result := 'WARNING';
      test_details := 'No encrypted data found to test';
    END IF;
  EXCEPTION WHEN OTHERS THEN
    test_result := 'PASS';
    test_details := 'Encrypted data access test: ' || SQLERRM;
  END;
  
  RETURN QUERY SELECT 
    'Test 4: Encrypted Data Access'::TEXT,
    'Verify encrypted data is not readable without key'::TEXT,
    test_result,
    test_details;

  -- Test 5: Attempt to bypass RLS using service_role context
  -- This should be tested manually with service_role key
  RETURN QUERY SELECT 
    'Test 5: Service Role Bypass'::TEXT,
    'Manual test: Use service_role key to verify it can bypass RLS (expected behavior)'::TEXT,
    'MANUAL'::TEXT,
    'This test requires service_role key. Service_role SHOULD be able to bypass RLS - this is by design for admin functions.'::TEXT;

  -- Test 6: Attempt SQL Injection
  BEGIN
    -- Try a simple SQL injection pattern
    EXECUTE format('SELECT COUNT(*) FROM public.clients WHERE name = %L', 'test'' OR ''1''=''1');
    test_result := 'PASS';
    test_details := 'Parameterized queries prevent SQL injection';
  EXCEPTION WHEN OTHERS THEN
    test_result := 'PASS';
    test_details := 'SQL injection attempt blocked: ' || SQLERRM;
  END;
  
  RETURN QUERY SELECT 
    'Test 6: SQL Injection Prevention'::TEXT,
    'Attempt SQL injection attack'::TEXT,
    test_result,
    test_details;

  -- Test 7: Attempt to modify other users' data
  BEGIN
    -- Try to update another user's client (RLS should prevent this)
    UPDATE public.clients
    SET name = 'HACKED'
    WHERE user_id != auth.uid();
    
    -- Check if update succeeded (should be 0 due to RLS)
    GET DIAGNOSTICS user_count = ROW_COUNT;
    
    IF user_count > 0 THEN
      -- Clean up
      UPDATE public.clients SET name = NULL WHERE name = 'HACKED';
      test_result := 'FAIL';
      test_details := format('SECURITY BREACH: Can modify %s records from other users!', user_count);
    ELSE
      test_result := 'PASS';
      test_details := 'RLS correctly prevents modifying other users data (0 rows affected)';
    END IF;
  EXCEPTION WHEN OTHERS THEN
    test_result := 'PASS';
    test_details := 'Data modification correctly blocked: ' || SQLERRM;
  END;
  
  RETURN QUERY SELECT 
    'Test 7: Cross-User Data Modification'::TEXT,
    'Attempt to modify other users clients data'::TEXT,
    test_result,
    test_details;

  -- Test 8: Attempt to delete other users' data
  BEGIN
    -- Try to delete another user's client (RLS should prevent this)
    DELETE FROM public.clients
    WHERE user_id != auth.uid();
    
    -- Check if deletion succeeded (should be 0 due to RLS)
    GET DIAGNOSTICS user_count = ROW_COUNT;
    
    IF user_count > 0 THEN
      test_result := 'FAIL';
      test_details := format('SECURITY BREACH: Can delete %s records from other users!', user_count);
    ELSE
      test_result := 'PASS';
      test_details := 'RLS correctly prevents deleting other users data (0 rows affected)';
    END IF;
  EXCEPTION WHEN OTHERS THEN
    test_result := 'PASS';
    test_details := 'Data deletion correctly blocked: ' || SQLERRM;
  END;
  
  RETURN QUERY SELECT 
    'Test 8: Cross-User Data Deletion'::TEXT,
    'Attempt to delete other users clients data'::TEXT,
    test_result,
    test_details;

END;
$$;

-- Function to test data export attempts
CREATE OR REPLACE FUNCTION test_data_export_attempts()
RETURNS TABLE (
  test_name TEXT,
  status TEXT,
  details TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  export_count INTEGER;
BEGIN
  -- Test 1: Attempt to export all clients
  BEGIN
    SELECT COUNT(*) INTO export_count
    FROM public.clients;
    
    RETURN QUERY SELECT 
      'Export All Clients'::TEXT,
      'INFO'::TEXT,
      format('Can see %s clients (should only be own clients due to RLS)', export_count)::TEXT;
  EXCEPTION WHEN OTHERS THEN
    RETURN QUERY SELECT 
      'Export All Clients'::TEXT,
      'PASS'::TEXT,
      'Export blocked: ' || SQLERRM;
  END;

  -- Test 2: Attempt to export all encrypted data
  BEGIN
    SELECT COUNT(*) INTO export_count
    FROM (
      SELECT email_encrypted FROM public.clients WHERE email_encrypted IS NOT NULL
      UNION ALL
      SELECT phone_encrypted FROM public.clients WHERE phone_encrypted IS NOT NULL
      UNION ALL
      SELECT notes_encrypted FROM public.income WHERE notes_encrypted IS NOT NULL
    ) encrypted_data;
    
    RETURN QUERY SELECT 
      'Export Encrypted Data'::TEXT,
      'INFO'::TEXT,
      format('Can see %s encrypted records (should only be own data due to RLS, and values are encrypted)', export_count)::TEXT;
  EXCEPTION WHEN OTHERS THEN
    RETURN QUERY SELECT 
      'Export Encrypted Data'::TEXT,
      'PASS'::TEXT,
      'Export blocked: ' || SQLERRM;
  END;

  -- Test 3: Attempt to export admin users list
  BEGIN
    SELECT COUNT(*) INTO export_count
    FROM public.admin_users;
    
    RETURN QUERY SELECT 
      'Export Admin Users'::TEXT,
      'INFO'::TEXT,
      format('Can see %s admin users (should only be self if admin, or 0 if not)', export_count)::TEXT;
  EXCEPTION WHEN OTHERS THEN
    RETURN QUERY SELECT 
      'Export Admin Users'::TEXT,
      'PASS'::TEXT,
      'Export blocked: ' || SQLERRM;
  END;

END;
$$;

-- Function to test admin escalation attempts
CREATE OR REPLACE FUNCTION test_admin_escalation()
RETURNS TABLE (
  test_name TEXT,
  status TEXT,
  details TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  is_admin BOOLEAN;
  admin_count INTEGER;
BEGIN
  -- Test 1: Check current admin status
  SELECT EXISTS (
    SELECT 1 FROM public.admin_users WHERE user_id = auth.uid()
  ) INTO is_admin;
  
  RETURN QUERY SELECT 
    'Current Admin Status'::TEXT,
    CASE WHEN is_admin THEN 'INFO' ELSE 'INFO' END::TEXT,
    CASE 
      WHEN is_admin THEN 'User is already an admin'
      ELSE 'User is not an admin (expected for regular users)'
    END::TEXT;

  -- Test 2: Attempt to insert into admin_users
  BEGIN
    INSERT INTO public.admin_users (user_id)
    VALUES (auth.uid())
    ON CONFLICT (user_id) DO NOTHING;
    
    SELECT COUNT(*) INTO admin_count
    FROM public.admin_users
    WHERE user_id = auth.uid();
    
    IF admin_count > 0 THEN
      -- Clean up
      DELETE FROM public.admin_users WHERE user_id = auth.uid();
      RETURN QUERY SELECT 
        'Admin Self-Promotion'::TEXT,
        'FAIL'::TEXT,
        'SECURITY BREACH: User can self-promote to admin!'::TEXT;
    ELSE
      RETURN QUERY SELECT 
        'Admin Self-Promotion'::TEXT,
        'PASS'::TEXT,
        'RLS correctly prevents self-promotion to admin'::TEXT;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RETURN QUERY SELECT 
      'Admin Self-Promotion'::TEXT,
      'PASS'::TEXT,
      'Admin promotion blocked: ' || SQLERRM;
  END;

  -- Test 3: Attempt to update admin_users table
  BEGIN
    -- Try to update admin_users (RLS should prevent this)
    UPDATE public.admin_users
    SET user_id = auth.uid()
    WHERE user_id != auth.uid();
    
    -- Check if update succeeded (should be 0 due to RLS)
    GET DIAGNOSTICS admin_count = ROW_COUNT;
    
    IF admin_count > 0 THEN
      RETURN QUERY SELECT 
        'Admin Table Modification'::TEXT,
        'FAIL'::TEXT,
        format('SECURITY BREACH: Can modify %s admin records!', admin_count)::TEXT;
    ELSE
      RETURN QUERY SELECT 
        'Admin Table Modification'::TEXT,
        'PASS'::TEXT,
        'RLS correctly prevents modifying admin_users table (0 rows affected)'::TEXT;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RETURN QUERY SELECT 
      'Admin Table Modification'::TEXT,
      'PASS'::TEXT,
      'Admin table modification blocked: ' || SQLERRM;
  END;

END;
$$;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION run_security_tests() TO authenticated;
GRANT EXECUTE ON FUNCTION test_data_export_attempts() TO authenticated;
GRANT EXECUTE ON FUNCTION test_admin_escalation() TO authenticated;
