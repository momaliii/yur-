#!/bin/bash
# Helper script to set up test environment variables
# Usage: source ./scripts/setup-test-env.sh

echo "🔧 Setting up test environment..."
echo ""

# Check if .env file exists
if [ -f .env ]; then
  echo "📄 Found .env file, loading variables..."
  export $(grep -v '^#' .env | xargs)
  echo "✅ Loaded from .env"
else
  echo "⚠️  No .env file found"
fi

echo ""
echo "Current environment variables:"
echo "  SUPABASE_URL: ${SUPABASE_URL:-❌ Not set}"
echo "  SUPABASE_ANON_KEY: ${SUPABASE_ANON_KEY:0:20}... (${#SUPABASE_ANON_KEY} chars)" 2>/dev/null || echo "  SUPABASE_ANON_KEY: ❌ Not set"
echo "  USER_TOKEN: ${USER_TOKEN:0:20}... (${#USER_TOKEN} chars)" 2>/dev/null || echo "  USER_TOKEN: ❌ Not set"
echo ""

if [ -z "$SUPABASE_URL" ] || [ -z "$SUPABASE_ANON_KEY" ]; then
  echo "❌ Missing required variables!"
  echo ""
  echo "Set them manually:"
  echo "  export SUPABASE_URL='https://your-project.supabase.co'"
  echo "  export SUPABASE_ANON_KEY='your-anon-key'"
  echo ""
fi

if [ -z "$USER_TOKEN" ]; then
  echo "⚠️  USER_TOKEN not set"
  echo ""
  echo "To get token from browser:"
  echo "  1. Open browser console (F12)"
  echo "  2. Run: const { data: { session } } = await supabase.auth.getSession();"
  echo "  3. Copy: session?.access_token"
  echo "  4. Set: export USER_TOKEN='your-token-here'"
  echo ""
fi

echo "✅ Setup complete!"
echo ""
echo "To run tests:"
echo "  ./scripts/test-with-real-token.sh"
echo "  ./scripts/test-blackbox-security.sh"
echo "  ./scripts/test-external-security.js"
