#!/bin/bash
# Verify if token is valid and complete
# Usage: ./scripts/verify-token.sh

USER_TOKEN="${USER_TOKEN:-}"

if [ -z "$USER_TOKEN" ]; then
  echo "❌ USER_TOKEN not set"
  echo ""
  echo "Set it:"
  echo "  export USER_TOKEN='your-token-here'"
  exit 1
fi

echo "🔍 Verifying Token..."
echo ""

# Check token length
token_length=${#USER_TOKEN}
echo "Token length: $token_length characters"

if [ "$token_length" -lt 100 ]; then
  echo "⚠️  WARNING: Token seems too short (should be 200+ characters)"
fi

# Check token parts
parts=$(echo "$USER_TOKEN" | tr '.' '\n' | wc -l | tr -d ' ')
echo "Token parts: $parts"

if [ "$parts" -eq 3 ]; then
  echo "✅ Token has correct structure (3 parts)"
elif [ "$parts" -eq 1 ]; then
  echo "❌ Token is incomplete! Only has header part."
  echo "   You need: header.payload.signature"
  echo ""
  echo "   Get full token from browser console:"
  echo "   const { data: { session } } = await supabase.auth.getSession();"
  echo "   console.log(session?.access_token);"
  exit 1
else
  echo "⚠️  Token has $parts parts (expected 3)"
fi

# Check if token starts with eyJ (base64 encoded JWT header)
if [[ "$USER_TOKEN" == eyJ* ]]; then
  echo "✅ Token starts correctly (eyJ = base64 JWT header)"
else
  echo "⚠️  Token doesn't start with 'eyJ' (might be invalid)"
fi

# Decode header (first part)
header=$(echo "$USER_TOKEN" | cut -d'.' -f1)
echo ""
echo "Token header (first part):"
echo "$header" | base64 -d 2>/dev/null | python3 -m json.tool 2>/dev/null || echo "$header (could not decode)"

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
if [ "$parts" -eq 3 ] && [ "$token_length" -gt 100 ]; then
  echo "✅ Token looks valid!"
  echo ""
  echo "Test it:"
  echo "  ./scripts/test-with-real-token.sh"
else
  echo "❌ Token is invalid or incomplete"
  echo ""
  echo "Get full token from browser:"
  echo "  See: scripts/GET_TOKEN_GUIDE.md"
fi
