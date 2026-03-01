#!/bin/bash
# Debug script to check actual API responses
# Usage: ./scripts/test-blackbox-debug.sh

SUPABASE_URL="${SUPABASE_URL:-}"
ANON_KEY="${SUPABASE_ANON_KEY:-}"

if [ -z "$SUPABASE_URL" ] || [ -z "$ANON_KEY" ]; then
  echo "Set SUPABASE_URL and SUPABASE_ANON_KEY"
  exit 1
fi

echo "Testing API responses..."
echo ""

# Test 1: clients without token
echo "=== Test 1: clients without token ==="
curl -s -X GET "${SUPABASE_URL}/rest/v1/clients" \
  -H "apikey: ${ANON_KEY}" \
  -H "Content-Type: application/json" \
  -w "\nHTTP_CODE: %{http_code}\n" | head -20
echo ""

# Test 2: admin_users without token
echo "=== Test 2: admin_users without token ==="
curl -s -X GET "${SUPABASE_URL}/rest/v1/admin_users" \
  -H "apikey: ${ANON_KEY}" \
  -H "Content-Type: application/json" \
  -w "\nHTTP_CODE: %{http_code}\n" | head -20
echo ""

# Test 3: encryption_keys without token
echo "=== Test 3: encryption_keys without token ==="
curl -s -X GET "${SUPABASE_URL}/rest/v1/encryption_keys" \
  -H "apikey: ${ANON_KEY}" \
  -H "Content-Type: application/json" \
  -w "\nHTTP_CODE: %{http_code}\n" | head -20
echo ""

echo "Done!"
