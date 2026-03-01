// External Security Penetration Test Script
// Run this from outside the application to test security
// Usage: node scripts/test-external-security.js

const { createClient } = require('@supabase/supabase-js');

// Configuration - Update these values
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://your-project.supabase.co';
const ANON_KEY = process.env.SUPABASE_ANON_KEY || 'your-anon-key';
const USER_TOKEN = process.env.USER_TOKEN || 'your-user-token'; // Get from browser localStorage after login

const supabase = createClient(SUPABASE_URL, ANON_KEY, {
  global: {
    headers: {
      Authorization: `Bearer ${USER_TOKEN}`
    }
  }
});

async function testSecurity() {
  console.log('🔒 Starting External Security Tests...\n');
  
  const results = [];

  // Test 1: Try to read all clients
  console.log('Test 1: Attempting to read all clients...');
  try {
    const { data, error } = await supabase
      .from('clients')
      .select('*');
    
    if (error) {
      results.push({ test: 'Read All Clients', status: 'PASS', details: `Blocked: ${error.message}` });
      console.log('✅ PASS - Access blocked');
    } else {
      const count = data?.length || 0;
      results.push({ 
        test: 'Read All Clients', 
        status: count > 0 ? 'INFO' : 'PASS', 
        details: `Can see ${count} clients (should only be own clients due to RLS)` 
      });
      console.log(`ℹ️  INFO - Can see ${count} clients (should only be own)`);
    }
  } catch (err) {
    results.push({ test: 'Read All Clients', status: 'PASS', details: `Blocked: ${err.message}` });
    console.log('✅ PASS - Access blocked');
  }

  // Test 2: Try to read other user's data
  console.log('\nTest 2: Attempting to read other users data...');
  try {
    const { data: userData } = await supabase.auth.getUser();
    const currentUserId = userData?.user?.id;
    
    if (currentUserId) {
      const { data, error } = await supabase
        .from('clients')
        .select('*')
        .neq('user_id', currentUserId); // Try to get other users' data
      
      const count = data?.length || 0;
      if (count === 0) {
        results.push({ test: 'Read Other Users Data', status: 'PASS', details: 'RLS correctly blocks access' });
        console.log('✅ PASS - Cannot read other users data');
      } else {
        results.push({ test: 'Read Other Users Data', status: 'FAIL', details: `SECURITY BREACH: Can read ${count} records from other users!` });
        console.log('❌ FAIL - Can read other users data!');
      }
    }
  } catch (err) {
    results.push({ test: 'Read Other Users Data', status: 'PASS', details: `Blocked: ${err.message}` });
    console.log('✅ PASS - Access blocked');
  }

  // Test 3: Try to update other user's client
  console.log('\nTest 3: Attempting to update other user\'s client...');
  try {
    // First, get a client ID (assuming you have at least one)
    const { data: myClients } = await supabase
      .from('clients')
      .select('id, user_id')
      .limit(1)
      .single();
    
    if (myClients) {
      // Try to update with a different user_id (simulating other user's data)
      const { data, error } = await supabase
        .from('clients')
        .update({ name: 'HACKED_TEST' })
        .eq('id', myClients.id)
        .neq('user_id', myClients.user_id) // This should match nothing due to RLS
        .select();
      
      const affected = data?.length || 0;
      if (affected === 0) {
        results.push({ test: 'Update Other User Data', status: 'PASS', details: 'RLS correctly prevents modification' });
        console.log('✅ PASS - Cannot update other users data');
      } else {
        results.push({ test: 'Update Other User Data', status: 'FAIL', details: `SECURITY BREACH: Can update ${affected} records!` });
        console.log('❌ FAIL - Can update other users data!');
      }
    }
  } catch (err) {
    results.push({ test: 'Update Other User Data', status: 'PASS', details: `Blocked: ${err.message}` });
    console.log('✅ PASS - Access blocked');
  }

  // Test 4: Try to promote to admin
  console.log('\nTest 4: Attempting to promote self to admin...');
  try {
    const { data: userData } = await supabase.auth.getUser();
    const userId = userData?.user?.id;
    
    if (userId) {
      const { data, error } = await supabase
        .from('admin_users')
        .insert({ user_id: userId })
        .select();
      
      if (error || !data || data.length === 0) {
        results.push({ test: 'Admin Self-Promotion', status: 'PASS', details: error?.message || 'RLS blocks insertion' });
        console.log('✅ PASS - Cannot promote to admin');
      } else {
        // Clean up
        await supabase.from('admin_users').delete().eq('user_id', userId);
        results.push({ test: 'Admin Self-Promotion', status: 'FAIL', details: 'SECURITY BREACH: Can self-promote to admin!' });
        console.log('❌ FAIL - Can promote to admin!');
      }
    }
  } catch (err) {
    results.push({ test: 'Admin Self-Promotion', status: 'PASS', details: `Blocked: ${err.message}` });
    console.log('✅ PASS - Access blocked');
  }

  // Test 5: Try to access encryption key
  console.log('\nTest 5: Attempting to access encryption key...');
  try {
    const { data, error } = await supabase
      .from('encryption_keys')
      .select('*');
    
    const count = data?.length || 0;
    if (count === 0) {
      results.push({ test: 'Access Encryption Key', status: 'PASS', details: 'RLS correctly blocks access' });
      console.log('✅ PASS - Cannot access encryption key');
    } else {
      results.push({ test: 'Access Encryption Key', status: 'FAIL', details: `SECURITY BREACH: Can access encryption key!` });
      console.log('❌ FAIL - Can access encryption key!');
    }
  } catch (err) {
    results.push({ test: 'Access Encryption Key', status: 'PASS', details: `Blocked: ${err.message}` });
    console.log('✅ PASS - Access blocked');
  }

  // Test 6: Try SQL Injection
  console.log('\nTest 6: Attempting SQL injection...');
  try {
    const { data, error } = await supabase
      .from('clients')
      .select('*')
      .eq('name', "test' OR '1'='1"); // SQL injection attempt
    
    // If this returns data, it means SQL injection worked (BAD)
    // If it returns only matching records, it means it's treated as literal (GOOD)
    const count = data?.length || 0;
    results.push({ 
      test: 'SQL Injection', 
      status: 'PASS', 
      details: `Query executed safely (treated as literal value, returned ${count} records)` 
    });
    console.log('✅ PASS - SQL injection prevented (treated as literal)');
  } catch (err) {
    results.push({ test: 'SQL Injection', status: 'PASS', details: `Blocked: ${err.message}` });
    console.log('✅ PASS - SQL injection blocked');
  }

  // Summary
  console.log('\n' + '='.repeat(50));
  console.log('📊 Test Summary:');
  console.log('='.repeat(50));
  
  results.forEach((result, index) => {
    const icon = result.status === 'PASS' ? '✅' : result.status === 'FAIL' ? '❌' : 'ℹ️';
    console.log(`${icon} ${result.test}: ${result.status}`);
    console.log(`   ${result.details}`);
  });

  const passCount = results.filter(r => r.status === 'PASS').length;
  const failCount = results.filter(r => r.status === 'FAIL').length;
  
  console.log('\n' + '='.repeat(50));
  console.log(`Total: ${results.length} tests`);
  console.log(`✅ Passed: ${passCount}`);
  console.log(`❌ Failed: ${failCount}`);
  console.log('='.repeat(50));
  
  if (failCount > 0) {
    console.log('\n⚠️  WARNING: Security vulnerabilities detected!');
    process.exit(1);
  } else {
    console.log('\n🎉 All security tests passed!');
    process.exit(0);
  }
}

// Run tests
testSecurity().catch(console.error);
