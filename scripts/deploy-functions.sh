#!/bin/bash

# YUR Finance - Automated Supabase Edge Functions Deployment Script
# This script deploys all admin Edge Functions to Supabase

set -e  # Exit on error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Discover function names to deploy (all folders under supabase/functions/ that contain index.ts)
FUNCTIONS=()
for dir in supabase/functions/*/; do
    [ -d "$dir" ] || continue
    if [ -f "${dir}index.ts" ]; then
        FUNCTIONS+=("$(basename "$dir")")
    fi
done

if [ ${#FUNCTIONS[@]} -eq 0 ]; then
    echo -e "${RED}❌ No functions found under supabase/functions/${NC}"
    echo "Expected folders like: supabase/functions/<name>/index.ts"
    exit 1
fi

echo -e "${BLUE}🚀 YUR Finance - Edge Functions Deployment${NC}"
echo -e "${YELLOW}Found ${#FUNCTIONS[@]} functions:${NC} ${FUNCTIONS[*]}"
echo ""

run_supabase() {
    if command -v supabase >/dev/null 2>&1; then
        supabase "$@"
    else
        # No global install needed (uses the latest CLI via npx)
        npx --yes supabase@latest "$@"
    fi
}

# Check for access token (for CI/CD or automated deployments)
ACCESS_TOKEN="${SUPABASE_ACCESS_TOKEN:-}"

# If access token is provided, login with it
if [ -n "$ACCESS_TOKEN" ]; then
    echo -e "${BLUE}🔐 Using provided access token for authentication...${NC}"
    run_supabase login --token "$ACCESS_TOKEN" || {
        echo -e "${RED}❌ Failed to login with access token${NC}"
        exit 1
    }
    echo ""
fi

# Check if logged in to Supabase
if ! run_supabase projects list &> /dev/null; then
    echo -e "${YELLOW}⚠️  Not logged in to Supabase.${NC}"
    echo ""
    echo "You can authenticate in one of these ways:"
    echo "  1. Run: supabase login"
    echo "  2. Set SUPABASE_ACCESS_TOKEN environment variable"
    echo "     export SUPABASE_ACCESS_TOKEN=your-token-here"
    echo ""
    echo "Get your access token from: https://supabase.com/dashboard/account/tokens"
    exit 1
fi

# Get project reference (optional, can be set via env var)
PROJECT_REF="${SUPABASE_PROJECT_REF:-}"

# Deploy each function
SUCCESS_COUNT=0
FAILED_FUNCTIONS=()

for func in "${FUNCTIONS[@]}"; do
    echo -e "${BLUE}📦 Deploying ${func}...${NC}"
    
    if [ -n "$PROJECT_REF" ]; then
        DEPLOY_CMD="run_supabase functions deploy ${func} --use-api --project-ref ${PROJECT_REF}"
    else
        DEPLOY_CMD="run_supabase functions deploy ${func} --use-api"
    fi
    
    if eval "$DEPLOY_CMD"; then
        echo -e "${GREEN}✅ ${func} deployed successfully${NC}"
        ((SUCCESS_COUNT++))
    else
        echo -e "${RED}❌ Failed to deploy ${func}${NC}"
        FAILED_FUNCTIONS+=("${func}")
    fi
    echo ""
done

# Summary
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
if [ ${#FAILED_FUNCTIONS[@]} -eq 0 ]; then
    echo -e "${GREEN}✅ All ${SUCCESS_COUNT} functions deployed successfully!${NC}"
    echo ""
    echo -e "${YELLOW}⚠️  Don't forget to set secrets in Supabase Dashboard:${NC}"
    echo "   - SUPABASE_URL"
    echo "   - SUPABASE_ANON_KEY"
    echo "   - SUPABASE_SERVICE_ROLE_KEY"
    exit 0
else
    echo -e "${RED}❌ Deployment completed with errors${NC}"
    echo -e "${GREEN}✅ Successfully deployed: ${SUCCESS_COUNT}/${#FUNCTIONS[@]}${NC}"
    echo -e "${RED}❌ Failed: ${FAILED_FUNCTIONS[*]}${NC}"
    exit 1
fi
