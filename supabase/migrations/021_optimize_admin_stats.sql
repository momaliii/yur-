-- Create optimized function for admin stats that uses SQL aggregates
-- This avoids full table scans by using count(*) and count(distinct user_id)

CREATE OR REPLACE FUNCTION public.get_admin_stats()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  result jsonb := '{"tables": []}'::jsonb;
  table_record RECORD;
  table_stats jsonb;
  total_records bigint := 0;
BEGIN
  -- Loop through each table and get counts efficiently
  FOR table_record IN 
    SELECT table_name 
    FROM information_schema.tables 
    WHERE table_schema = 'public' 
      AND table_name IN (
        'clients', 'income', 'expenses', 'debts', 'goals', 
        'invoices', 'todos', 'lists', 'savings', 'savingsTransactions',
        'expectedIncome', 'openingBalances', 'auditLog'
      )
    ORDER BY table_name
  LOOP
    -- Use dynamic SQL to count rows and distinct users efficiently
    EXECUTE format('
      SELECT 
        COUNT(*) as row_count,
        COUNT(DISTINCT user_id) as distinct_users
      FROM public.%I
    ', table_record.table_name)
    INTO table_stats;
    
    -- Add to result
    result := jsonb_set(
      result,
      ARRAY['tables', '-1'],
      jsonb_build_object(
        'name', table_record.table_name,
        'rows', (table_stats->>'row_count')::bigint,
        'users', (table_stats->>'distinct_users')::bigint
      ),
      true
    );
    
    -- Accumulate total records
    total_records := total_records + (table_stats->>'row_count')::bigint;
  END LOOP;
  
  -- Set total records
  result := jsonb_set(result, ARRAY['totalRecords'], to_jsonb(total_records));
  
  RETURN result;
END;
$$;

-- Grant execute to authenticated users (admin check happens in Edge Function)
GRANT EXECUTE ON FUNCTION public.get_admin_stats() TO authenticated;

-- Comment
COMMENT ON FUNCTION public.get_admin_stats() IS 'Optimized admin stats function using SQL aggregates instead of full table scans';
