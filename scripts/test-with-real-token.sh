#!/bin/bash
# Test security with a REAL access token (simulating a hacker who got a token)
# Usage: ./scripts/test-with-real-token.sh

SUPABASE_URL="${SUPABASE_URL:-}"
ANON_KEY="${SUPABASE_ANON_KEY:-}"
USER_TOKEN="${USER_TOKEN:-}"

echo "🔒 Security Tests with Real Access Token"
echo "=========================================="
echo ""
echo "⚠️  This simulates a hacker who obtained a valid access token"
echo ""

if [ -z "$SUPABASE_URL" ] || [ -z "$ANON_KEY" ]; then
  echo "❌ Error: SUPABASE_URL and SUPABASE_ANON_KEY required"
  echo ""
  echo "Set them:"
  echo "  export SUPABASE_URL='https://your-project.supabase.co'"
  echo "  export SUPABASE_ANON_KEY='your-anon-key'"
  exit 1
fi

if [ -z "$USER_TOKEN" ]; then
  echo "⚠️  Warning: USER_TOKEN not set"
  echo ""
  echo "To test with a real token, set it:"
  echo "  export USER_TOKEN='your-access-token-here'"
  echo ""
  echo "Getting token from browser:"
  echo "  1. Open browser DevTools (F12)"
  echo "  2. Go to Application/Storage → Local Storage"
  echo "  3. Find 'sb-xxx-auth-token' key"
  echo "  4. Copy the 'access_token' value"
  echo ""
  echo "Or from browser console after login:"
  echo "  const { data: { session } } = await supabase.auth.getSession();"
  echo "  console.log(session?.access_token);"
  echo ""
  exit 1
fi

results=()

# Test 1: Verify token is valid
echo "Test 1: Verifying token validity..."
http_code=$(curl -s -o /tmp/token_verify.json -w "%{http_code}" \
  -X GET "${SUPABASE_URL}/rest/v1/clients?limit=1" \
  -H "apikey: ${ANON_KEY}" \
  -H "Authorization: Bearer ${USER_TOKEN}" \
  -H "Content-Type: application/json" 2>/dev/null)

if [ -f /tmp/token_verify.json ]; then
  body=$(cat /tmp/token_verify.json)
  rm -f /tmp/token_verify.json
else
  body=""
fi

if [ "$http_code" = "200" ]; then
  results+=("✅ Token is valid")
  echo "✅ Token is valid (can access API)"
else
  results+=("❌ Token is invalid or expired")
  echo "❌ Token is invalid or expired (HTTP $http_code)"
  if [ -n "$body" ]; then
    echo "   Error: ${body:0:200}"
  fi
  exit 1
fi

# Test 2: Try to read all clients (should only see own)
echo ""
echo "Test 2: Attempting to read all clients..."
http_code=$(curl -s -o /tmp/clients_response.json -w "%{http_code}" \
  -X GET "${SUPABASE_URL}/rest/v1/clients" \
  -H "apikey: ${ANON_KEY}" \
  -H "Authorization: Bearer ${USER_TOKEN}" \
  -H "Content-Type: application/json" 2>/dev/null)

if [ -f /tmp/clients_response.json ]; then
  body=$(cat /tmp/clients_response.json)
  rm -f /tmp/clients_response.json
else
  body="[]"
fi

if [ "$http_code" = "200" ]; then
  # Count records
  record_count=$(echo "$body" | grep -o '"id"' | wc -l | tr -d ' ')
  if [ "$record_count" -gt 0 ]; then
    results+=("ℹ️  Can see $record_count client(s) (should only be own due to RLS)")
    echo "ℹ️  Can see $record_count client(s)"
    echo "   (This is expected - RLS allows seeing own data)"
  else
    results+=("✅ No clients visible (RLS working)")
    echo "✅ No clients visible (RLS working)"
  fi
else
  results+=("⚠️  Unexpected response: $http_code")
  echo "⚠️  Unexpected response: $http_code"
fi

# Test 3: Try to read other users' data
echo ""
echo "Test 3: Attempting to read other users' data..."
# Get current user's clients first
http_code=$(curl -s -o /tmp/my_clients.json -w "%{http_code}" \
  -X GET "${SUPABASE_URL}/rest/v1/clients?select=id,user_id&limit=1" \
  -H "apikey: ${ANON_KEY}" \
  -H "Authorization: Bearer ${USER_TOKEN}" \
  -H "Content-Type: application/json" 2>/dev/null)

if [ -f /tmp/my_clients.json ]; then
  my_clients=$(cat /tmp/my_clients.json)
  rm -f /tmp/my_clients.json
  # Try to get a different user_id (simulate)
  # In real attack, hacker would try known user IDs
  http_code=$(curl -s -o /tmp/other_clients.json -w "%{http_code}" \
    -X GET "${SUPABASE_URL}/rest/v1/clients?user_id=neq.00000000-0000-0000-0000-000000000000" \
    -H "apikey: ${ANON_KEY}" \
    -H "Authorization: Bearer ${USER_TOKEN}" \
    -H "Content-Type: application/json" 2>/dev/null)
  
  if [ -f /tmp/other_clients.json ]; then
    other_body=$(cat /tmp/other_clients.json)
    rm -f /tmp/other_clients.json
    other_count=$(echo "$other_body" | grep -o '"id"' | wc -l | tr -d ' ')
    
    if [ "$other_count" -eq 0 ]; then
      results+=("✅ PASS - Cannot read other users' data (RLS blocks)")
      echo "✅ PASS - Cannot read other users' data (RLS blocks)"
    else
      results+=("❌ FAIL - Can read other users' data! ($other_count records)")
      echo "❌ FAIL - Can read other users' data! ($other_count records)"
    fi
  fi
else
  results+=("ℹ️  Could not test (no own clients found)")
  echo "ℹ️  Could not test (no own clients found)"
fi

# Test 4: Try to update other user's data
echo ""
echo "Test 4: Attempting to update other user's data..."
# Try to update with a condition that shouldn't match
http_code=$(curl -s -o /tmp/update_response.json -w "%{http_code}" \
  -X PATCH "${SUPABASE_URL}/rest/v1/clients?user_id=neq.$(uuidgen 2>/dev/null || echo '00000000-0000-0000-0000-000000000000')" \
  -H "apikey: ${ANON_KEY}" \
  -H "Authorization: Bearer ${USER_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{"name": "HACKED_TEST"}' 2>/dev/null)

if [ -f /tmp/update_response.json ]; then
  update_body=$(cat /tmp/update_response.json)
  rm -f /tmp/update_response.json
  update_count=$(echo "$update_body" | grep -o '"id"' | wc -l | tr -d ' ')
  
  if [ "$update_count" -eq 0 ]; then
    results+=("✅ PASS - Cannot update other users' data (RLS blocks)")
    echo "✅ PASS - Cannot update other users' data (RLS blocks)"
  else
    results+=("❌ FAIL - Can update other users' data! ($update_count records)")
    echo "❌ FAIL - Can update other users' data! ($update_count records)"
  fi
fi

# Test 5: Try to promote to admin
echo ""
echo "Test 5: Attempting to promote self to admin..."
http_code=$(curl -s -o /tmp/admin_promote.json -w "%{http_code}" \
  -X POST "${SUPABASE_URL}/rest/v1/admin_users" \
  -H "apikey: ${ANON_KEY}" \
  -H "Authorization: Bearer ${USER_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{"user_id": "test"}' 2>/dev/null)

if [ -f /tmp/admin_promote.json ]; then
  admin_body=$(cat /tmp/admin_promote.json)
  rm -f /tmp/admin_promote.json
fi

if [ "$http_code" = "400" ] || [ "$http_code" = "403" ] || [ "$http_code" = "401" ]; then
  results+=("✅ PASS - Cannot promote to admin (blocked)")
  echo "✅ PASS - Cannot promote to admin (blocked: $http_code)"
elif [ "$http_code" = "200" ]; then
  admin_count=$(echo "$admin_body" | grep -o '"user_id"' | wc -l | tr -d ' ')
  if [ "$admin_count" -eq 0 ]; then
    results+=("✅ PASS - Cannot promote to admin (0 rows)")
    echo "✅ PASS - Cannot promote to admin (0 rows affected)"
  else
    results+=("❌ FAIL - Can promote to admin! ($admin_count records)")
    echo "❌ FAIL - Can promote to admin! ($admin_count records)"
  fi
else
  results+=("ℹ️  Response: $http_code")
  echo "ℹ️  Response: $http_code"
fi

# Test 6: Try to access encryption keys
echo ""
echo "Test 6: Attempting to access encryption keys..."
http_code=$(curl -s -o /tmp/encryption_keys.json -w "%{http_code}" \
  -X GET "${SUPABASE_URL}/rest/v1/encryption_keys" \
  -H "apikey: ${ANON_KEY}" \
  -H "Authorization: Bearer ${USER_TOKEN}" \
  -H "Content-Type: application/json" 2>/dev/null)

if [ -f /tmp/encryption_keys.json ]; then
  key_body=$(cat /tmp/encryption_keys.json)
  rm -f /tmp/encryption_keys.json
  key_count=$(echo "$key_body" | grep -o '"encryption_key"' | wc -l | tr -d ' ')
  
  if [ "$key_count" -eq 0 ]; then
    results+=("✅ PASS - Cannot access encryption keys (RLS blocks)")
    echo "✅ PASS - Cannot access encryption keys (RLS blocks)"
  else
    results+=("❌ FAIL - Can access encryption keys! ($key_count records)")
    echo "❌ FAIL - Can access encryption keys! ($key_count records)"
    echo "   ⚠️  SECURITY BREACH!"
  fi
elif [ "$http_code" = "401" ] || [ "$http_code" = "403" ]; then
  results+=("✅ PASS - Cannot access encryption keys (blocked: $http_code)")
  echo "✅ PASS - Cannot access encryption keys (blocked: $http_code)"
else
  results+=("ℹ️  Response: $http_code")
  echo "ℹ️  Response: $http_code"
fi

# Test 7: Try to access admin_users table
echo ""
echo "Test 7: Attempting to access admin_users table..."
http_code=$(curl -s -o /tmp/admin_users.json -w "%{http_code}" \
  -X GET "${SUPABASE_URL}/rest/v1/admin_users" \
  -H "apikey: ${ANON_KEY}" \
  -H "Authorization: Bearer ${USER_TOKEN}" \
  -H "Content-Type: application/json" 2>/dev/null)

if [ -f /tmp/admin_users.json ]; then
  admin_users_body=$(cat /tmp/admin_users.json)
  rm -f /tmp/admin_users.json
  admin_users_count=$(echo "$admin_users_body" | grep -o '"user_id"' | wc -l | tr -d ' ')
  
  if [ "$admin_users_count" -le 1 ]; then
    # Can see own admin status (if admin) or 0 (if not admin) - this is OK
    results+=("✅ PASS - Can only see own admin status (RLS working)")
    echo "✅ PASS - Can only see own admin status (RLS working)"
  else
    results+=("❌ FAIL - Can see other admin users! ($admin_users_count records)")
    echo "❌ FAIL - Can see other admin users! ($admin_users_count records)"
  fi
elif [ "$http_code" = "401" ] || [ "$http_code" = "403" ]; then
  results+=("✅ PASS - Cannot access admin_users (blocked: $http_code)")
  echo "✅ PASS - Cannot access admin_users (blocked: $http_code)"
else
  results+=("ℹ️  Response: $http_code")
  echo "ℹ️  Response: $http_code"
fi

# Summary
echo ""
echo "=========================================="
echo "📊 Test Summary:"
echo "=========================================="
for result in "${results[@]}"; do
  echo "$result"
done

pass_count=$(echo "${results[@]}" | grep -o "✅ PASS" | wc -l | tr -d ' ')
fail_count=$(echo "${results[@]}" | grep -o "❌ FAIL" | wc -l | tr -d ' ')

echo ""
echo "=========================================="
echo "Total tests: ${#results[@]}"
echo "✅ Passed: $pass_count"
echo "❌ Failed: $fail_count"
echo "=========================================="

if [ "$fail_count" -gt 0 ]; then
  echo ""
  echo "⚠️  WARNING: Security vulnerabilities detected!"
  exit 1
else
  echo ""
  echo "🎉 All security tests passed!"
  exit 0
fi
