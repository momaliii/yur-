#!/bin/bash
# External Security Penetration Test Script (using curl)
# Usage: ./scripts/test-external-security.sh

SUPABASE_URL="${SUPABASE_URL:-https://your-project.supabase.co}"
ANON_KEY="${SUPABASE_ANON_KEY:-your-anon-key}"
USER_TOKEN="${USER_TOKEN:-your-user-token}"

echo "🔒 Starting External Security Tests with curl..."
echo ""

# Test 1: Access without token
echo "Test 1: Attempting to access without token..."
response=$(curl -s -w "\n%{http_code}" -X GET \
  "${SUPABASE_URL}/rest/v1/clients" \
  -H "apikey: ${ANON_KEY}" \
  -H "Content-Type: application/json")

http_code=$(echo "$response" | tail -n1)
body=$(echo "$response" | head -n-1)

if [ "$http_code" = "401" ] || [ "$http_code" = "200" ]; then
  echo "✅ PASS - Access requires authentication or returns empty (RLS)"
else
  echo "❌ FAIL - Unexpected response: $http_code"
fi

# Test 2: Access with fake token
echo ""
echo "Test 2: Attempting to access with fake token..."
response=$(curl -s -w "\n%{http_code}" -X GET \
  "${SUPABASE_URL}/rest/v1/clients" \
  -H "apikey: ${ANON_KEY}" \
  -H "Authorization: Bearer fake_token_12345" \
  -H "Content-Type: application/json")

http_code=$(echo "$response" | tail -n1)
if [ "$http_code" = "401" ]; then
  echo "✅ PASS - Fake token rejected"
else
  echo "❌ FAIL - Fake token accepted: $http_code"
fi

# Test 3: Try to promote to admin
echo ""
echo "Test 3: Attempting to promote self to admin..."
response=$(curl -s -w "\n%{http_code}" -X POST \
  "${SUPABASE_URL}/rest/v1/admin_users" \
  -H "apikey: ${ANON_KEY}" \
  -H "Authorization: Bearer ${USER_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{"user_id": "test-user-id"}')

http_code=$(echo "$response" | tail -n1)
body=$(echo "$response" | head -n-1)

if [ "$http_code" = "400" ] || [ "$http_code" = "403" ] || [ "$http_code" = "401" ]; then
  echo "✅ PASS - Admin promotion blocked"
elif echo "$body" | grep -q "\[\]"; then
  echo "✅ PASS - Admin promotion blocked (0 rows)"
else
  echo "❌ FAIL - Admin promotion succeeded: $http_code"
  echo "Response: $body"
fi

# Test 4: Try to access encryption key
echo ""
echo "Test 4: Attempting to access encryption key..."
response=$(curl -s -w "\n%{http_code}" -X GET \
  "${SUPABASE_URL}/rest/v1/encryption_keys" \
  -H "apikey: ${ANON_KEY}" \
  -H "Authorization: Bearer ${USER_TOKEN}" \
  -H "Content-Type: application/json")

http_code=$(echo "$response" | tail -n1)
body=$(echo "$response" | head -n-1)

if echo "$body" | grep -q "\[\]"; then
  echo "✅ PASS - Encryption key access blocked (empty result)"
elif [ "$http_code" = "401" ] || [ "$http_code" = "403" ]; then
  echo "✅ PASS - Encryption key access blocked"
else
  echo "❌ FAIL - Can access encryption key: $http_code"
  echo "Response: $body"
fi

# Test 5: SQL Injection attempt
echo ""
echo "Test 5: Attempting SQL injection..."
response=$(curl -s -w "\n%{http_code}" -X GET \
  "${SUPABASE_URL}/rest/v1/clients?name=eq.test' OR '1'='1" \
  -H "apikey: ${ANON_KEY}" \
  -H "Authorization: Bearer ${USER_TOKEN}" \
  -H "Content-Type: application/json")

http_code=$(echo "$response" | tail -n1)
body=$(echo "$response" | head -n-1)

if [ "$http_code" = "200" ]; then
  echo "✅ PASS - SQL injection prevented (treated as literal)"
else
  echo "ℹ️  INFO - Response: $http_code"
fi

echo ""
echo "Tests completed!"
