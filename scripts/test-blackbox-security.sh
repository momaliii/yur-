#!/bin/bash
# Black Box Security Test - بدون أي معلومات مسبقة
# Usage: ./scripts/test-blackbox-security.sh

# هذه الاختبارات تحاكي سيناريو عندما لا يملك المخترق أي معلومات

SUPABASE_URL="${SUPABASE_URL:-}"
ANON_KEY="${SUPABASE_ANON_KEY:-}"

echo "🔒 Black Box Security Tests (No Prior Information)"
echo "=================================================="
echo ""

if [ -z "$SUPABASE_URL" ] || [ -z "$ANON_KEY" ]; then
  echo "⚠️  Note: SUPABASE_URL and ANON_KEY not set"
  echo "   These tests simulate a hacker who discovered these from Frontend code"
  echo "   (This is normal - ANON_KEY is safe to expose)"
  echo ""
  echo "   Set them to run full tests:"
  echo "   export SUPABASE_URL='https://your-project.supabase.co'"
  echo "   export SUPABASE_ANON_KEY='your-anon-key'"
  echo ""
fi

results=()

# Test 1: Access without user token
if [ -n "$SUPABASE_URL" ] && [ -n "$ANON_KEY" ]; then
  echo "Test 1: Attempting to access data without user token..."
  http_code=$(curl -s -o /tmp/response_body.json -w "%{http_code}" \
    -X GET "${SUPABASE_URL}/rest/v1/clients" \
    -H "apikey: ${ANON_KEY}" \
    -H "Content-Type: application/json" 2>/dev/null)
  
  if [ -f /tmp/response_body.json ]; then
    body=$(cat /tmp/response_body.json)
    rm -f /tmp/response_body.json
  else
    body=""
  fi
  
  if [ "$http_code" = "200" ]; then
    # Check if body is empty array
    body_trimmed=$(echo "$body" | tr -d '[:space:]')
    if [ "$body_trimmed" = "[]" ] || [ -z "$body_trimmed" ]; then
      results+=("✅ PASS - Access without token returns empty (RLS blocks)")
      echo "✅ PASS - Returns empty array (RLS working)"
    else
      # Check if body contains actual data (JSON array with objects)
      if echo "$body" | grep -qE '"[^"]+"\s*:'; then
        # Count JSON objects in array (look for opening braces after [)
        object_count=$(echo "$body" | grep -o '{' | wc -l | tr -d ' ')
        if [ "$object_count" -gt 0 ]; then
          results+=("❌ FAIL - Can access data without user token! (Found $object_count record(s))")
          echo "❌ FAIL - Can access data without token! (Found $object_count record(s))"
          echo "   Response preview: ${body:0:150}..."
        else
          results+=("✅ PASS - Access without token returns empty (RLS blocks)")
          echo "✅ PASS - Returns empty (RLS working)"
        fi
      else
        # Might be error message or other non-data response
        results+=("✅ PASS - Access without token returns empty (RLS blocks)")
        echo "✅ PASS - No data returned (RLS working)"
      fi
    fi
  elif [ "$http_code" = "401" ]; then
    results+=("✅ PASS - Access requires authentication")
    echo "✅ PASS - Access requires authentication"
  else
    results+=("ℹ️  INFO - Response: $http_code")
    echo "ℹ️  INFO - Response: $http_code"
    if [ -n "$body" ]; then
      echo "   Body: ${body:0:100}..."
    fi
  fi
else
  echo "Test 1: Skipped (no credentials)"
fi

# Test 2: Try random fake tokens
if [ -n "$SUPABASE_URL" ] && [ -n "$ANON_KEY" ]; then
  echo ""
  echo "Test 2: Testing random fake tokens (brute force simulation)..."
  fake_tokens=(
    "fake_token_12345"
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.fake"
    "$(openssl rand -hex 32 2>/dev/null || echo 'random_hex_32')"
    "$(openssl rand -base64 32 2>/dev/null || echo 'random_base64_32')"
  )
  
  pass_count=0
  for token in "${fake_tokens[@]}"; do
    response=$(curl -s -o /dev/null -w "%{http_code}" \
      -X GET "${SUPABASE_URL}/rest/v1/clients" \
      -H "apikey: ${ANON_KEY}" \
      -H "Authorization: Bearer ${token}" 2>/dev/null)
    
    if [ "$response" = "401" ]; then
      pass_count=$((pass_count + 1))
    else
      echo "  ⚠️  Token accepted: $response"
    fi
  done
  
  if [ $pass_count -eq ${#fake_tokens[@]} ]; then
    results+=("✅ PASS - All fake tokens rejected (401)")
    echo "✅ PASS - All ${#fake_tokens[@]} fake tokens rejected"
  else
    results+=("❌ FAIL - Some fake tokens accepted!")
    echo "❌ FAIL - Some tokens were accepted!"
  fi
else
  echo "Test 2: Skipped (no credentials)"
fi

# Test 3: SQL Injection attempt
if [ -n "$SUPABASE_URL" ] && [ -n "$ANON_KEY" ]; then
  echo ""
  echo "Test 3: Attempting SQL injection..."
  http_code=$(curl -s -o /tmp/sql_injection_response.json -w "%{http_code}" \
    -X GET "${SUPABASE_URL}/rest/v1/clients?name=eq.test' OR '1'='1" \
    -H "apikey: ${ANON_KEY}" \
    -H "Content-Type: application/json" 2>/dev/null)
  
  if [ "$http_code" = "200" ]; then
    if [ -f /tmp/sql_injection_response.json ]; then
      body=$(cat /tmp/sql_injection_response.json)
      rm -f /tmp/sql_injection_response.json
      # Check if it's empty (good) or contains data (bad - SQL injection worked)
      if echo "$body" | grep -q "\[\]" || [ -z "$body" ] || [ "$body" = "[]" ]; then
        results+=("✅ PASS - SQL injection prevented (treated as literal, returns empty)")
        echo "✅ PASS - SQL injection prevented (returns empty)"
      else
        results+=("⚠️  WARNING - SQL injection may have worked (got data)")
        echo "⚠️  WARNING - Got response with data (may indicate SQL injection)"
      fi
    else
      results+=("✅ PASS - SQL injection prevented")
      echo "✅ PASS - SQL injection prevented"
    fi
  elif [ "$http_code" = "000" ]; then
    results+=("⚠️  WARNING - Network error (curl failed)")
    echo "⚠️  WARNING - Network error (check URL and connectivity)"
  else
    results+=("ℹ️  INFO - Response: $http_code")
    echo "ℹ️  INFO - Response: $http_code"
  fi
else
  echo "Test 3: Skipped (no credentials)"
fi

# Test 4: Try to access encryption keys
if [ -n "$SUPABASE_URL" ] && [ -n "$ANON_KEY" ]; then
  echo ""
  echo "Test 4: Attempting to access encryption_keys table..."
  http_code=$(curl -s -o /tmp/encryption_keys_response.json -w "%{http_code}" \
    -X GET "${SUPABASE_URL}/rest/v1/encryption_keys" \
    -H "apikey: ${ANON_KEY}" \
    -H "Content-Type: application/json" 2>/dev/null)
  
  if [ -f /tmp/encryption_keys_response.json ]; then
    body=$(cat /tmp/encryption_keys_response.json)
    rm -f /tmp/encryption_keys_response.json
  else
    body=""
  fi
  
  if [ "$http_code" = "200" ]; then
    if echo "$body" | grep -q "\[\]" || [ -z "$body" ] || [ "$body" = "[]" ]; then
      results+=("✅ PASS - Encryption keys access blocked (empty)")
      echo "✅ PASS - Returns empty (RLS blocks)"
    else
      # Check if body contains actual data
      if echo "$body" | grep -q "encryption_key\|id"; then
        results+=("❌ FAIL - Can access encryption keys!")
        echo "❌ FAIL - Can access encryption keys!"
        echo "   Response preview: ${body:0:200}..."
      else
        results+=("✅ PASS - Encryption keys access blocked (empty)")
        echo "✅ PASS - Returns empty (RLS blocks)"
      fi
    fi
  elif [ "$http_code" = "401" ] || [ "$http_code" = "403" ]; then
    results+=("✅ PASS - Encryption keys access blocked")
    echo "✅ PASS - Access blocked: $http_code"
  else
    results+=("ℹ️  INFO - Response: $http_code")
    echo "ℹ️  INFO - Response: $http_code"
  fi
else
  echo "Test 4: Skipped (no credentials)"
fi

# Test 5: Try to access admin_users
if [ -n "$SUPABASE_URL" ] && [ -n "$ANON_KEY" ]; then
  echo ""
  echo "Test 5: Attempting to access admin_users table..."
  http_code=$(curl -s -o /tmp/admin_users_response.json -w "%{http_code}" \
    -X GET "${SUPABASE_URL}/rest/v1/admin_users" \
    -H "apikey: ${ANON_KEY}" \
    -H "Content-Type: application/json" 2>/dev/null)
  
  if [ -f /tmp/admin_users_response.json ]; then
    body=$(cat /tmp/admin_users_response.json)
    rm -f /tmp/admin_users_response.json
  else
    body=""
  fi
  
  if [ "$http_code" = "200" ]; then
    # Check if body is empty array or contains data
    body_trimmed=$(echo "$body" | tr -d '[:space:]')
    if [ "$body_trimmed" = "[]" ] || [ -z "$body_trimmed" ]; then
      results+=("✅ PASS - Admin users access blocked (empty)")
      echo "✅ PASS - Returns empty (RLS blocks)"
    else
      # Check if body contains actual admin data (JSON array with objects)
      if echo "$body" | grep -qE '"user_id"|"created_at"'; then
        # Count JSON objects in array
        object_count=$(echo "$body" | grep -o '"user_id"' | wc -l | tr -d ' ')
        if [ "$object_count" -gt 0 ]; then
          results+=("❌ FAIL - Can access admin_users! (Found $object_count admin record(s))")
          echo "❌ FAIL - Can access admin_users! (Found $object_count record(s))"
          echo "   Response preview: ${body:0:200}..."
        else
          results+=("✅ PASS - Admin users access blocked (empty)")
          echo "✅ PASS - Returns empty (RLS blocks)"
        fi
      else
        # Might be error message or other non-data response
        results+=("✅ PASS - Admin users access blocked (no admin data)")
        echo "✅ PASS - No admin data returned"
      fi
    fi
  elif [ "$http_code" = "401" ] || [ "$http_code" = "403" ]; then
    results+=("✅ PASS - Admin users access blocked")
    echo "✅ PASS - Access blocked: $http_code"
  else
    results+=("ℹ️  INFO - Response: $http_code")
    echo "ℹ️  INFO - Response: $http_code"
    if [ -n "$body" ]; then
      echo "   Body: ${body:0:100}..."
    fi
  fi
else
  echo "Test 5: Skipped (no credentials)"
fi

# Test 6: Try to enumerate tables
if [ -n "$SUPABASE_URL" ] && [ -n "$ANON_KEY" ]; then
  echo ""
  echo "Test 6: Attempting to enumerate common table names..."
  tables=("clients" "users" "admin_users" "income" "expenses" "debts" "encryption_keys")
  accessible_tables=()
  
  for table in "${tables[@]}"; do
    response=$(curl -s -o /dev/null -w "%{http_code}" \
      -X GET "${SUPABASE_URL}/rest/v1/${table}" \
      -H "apikey: ${ANON_KEY}" 2>/dev/null)
    
    if [ "$response" = "200" ]; then
      # Check if it returns data or empty
      data_response=$(curl -s \
        -X GET "${SUPABASE_URL}/rest/v1/${table}?limit=1" \
        -H "apikey: ${ANON_KEY}" 2>/dev/null)
      
      if ! echo "$data_response" | grep -q "\[\]"; then
        accessible_tables+=("$table")
      fi
    fi
  done
  
  if [ ${#accessible_tables[@]} -eq 0 ]; then
    results+=("✅ PASS - No tables accessible without authentication")
    echo "✅ PASS - All tables protected (RLS working)"
  else
    results+=("⚠️  WARNING - Some tables accessible: ${accessible_tables[*]}")
    echo "⚠️  WARNING - Tables accessible: ${accessible_tables[*]}"
  fi
else
  echo "Test 6: Skipped (no credentials)"
fi

# Summary
echo ""
echo "=================================================="
echo "📊 Test Summary:"
echo "=================================================="
for result in "${results[@]}"; do
  echo "$result"
done

pass_count=$(echo "${results[@]}" | grep -o "✅ PASS" | wc -l | tr -d ' ')
fail_count=$(echo "${results[@]}" | grep -o "❌ FAIL" | wc -l | tr -d ' ')

echo ""
echo "=================================================="
echo "Total tests: ${#results[@]}"
echo "✅ Passed: $pass_count"
echo "❌ Failed: $fail_count"
echo "=================================================="

if [ "$fail_count" -gt 0 ]; then
  echo ""
  echo "⚠️  WARNING: Security vulnerabilities detected!"
  exit 1
else
  echo ""
  echo "🎉 All security tests passed!"
  exit 0
fi
