# YUR Finance - Automated Supabase Edge Functions Deployment Script (PowerShell)
# This script deploys all admin Edge Functions to Supabase

$ErrorActionPreference = "Stop"

# Discover function names to deploy (all folders under supabase/functions/ that contain index.ts)
$FunctionsRoot = Join-Path (Get-Location) "supabase/functions"
if (-not (Test-Path $FunctionsRoot)) {
    Write-Host "❌ Could not find supabase/functions directory." -ForegroundColor Red
    exit 1
}

$FUNCTIONS = Get-ChildItem -Path $FunctionsRoot -Directory | Where-Object {
    Test-Path (Join-Path $_.FullName "index.ts")
} | ForEach-Object { $_.Name }

if (-not $FUNCTIONS -or $FUNCTIONS.Count -eq 0) {
    Write-Host "❌ No functions found under supabase/functions/" -ForegroundColor Red
    Write-Host "Expected folders like: supabase/functions/<name>/index.ts"
    exit 1
}

Write-Host "🚀 YUR Finance - Edge Functions Deployment" -ForegroundColor Blue
Write-Host ("Found {0} functions: {1}" -f $FUNCTIONS.Count, ($FUNCTIONS -join ", ")) -ForegroundColor Yellow
Write-Host ""

function Invoke-Supabase {
    param(
        [Parameter(ValueFromRemainingArguments = $true)]
        [string[]] $Args
    )
    try {
        $null = Get-Command supabase -ErrorAction Stop
        & supabase @Args
    } catch {
        # No global install needed (uses the latest CLI via npx)
        & npx --yes supabase@latest @Args
    }
}

# Check for access token (for CI/CD or automated deployments)
$ACCESS_TOKEN = $env:SUPABASE_ACCESS_TOKEN

# If access token is provided, login with it
if ($ACCESS_TOKEN) {
    Write-Host "🔐 Using provided access token for authentication..." -ForegroundColor Blue
    Invoke-Supabase login --token $ACCESS_TOKEN
    if ($LASTEXITCODE -ne 0) {
        Write-Host "❌ Failed to login with access token" -ForegroundColor Red
        exit 1
    }
    Write-Host ""
}

# Check if logged in to Supabase
try {
    $null = Invoke-Supabase projects list 2>&1
} catch {
    Write-Host "⚠️  Not logged in to Supabase." -ForegroundColor Yellow
    Write-Host ""
    Write-Host "You can authenticate in one of these ways:"
    Write-Host "  1. Run: supabase login"
    Write-Host "  2. Set SUPABASE_ACCESS_TOKEN environment variable"
    Write-Host "     `$env:SUPABASE_ACCESS_TOKEN = 'your-token-here'"
    Write-Host ""
    Write-Host "Get your access token from: https://supabase.com/dashboard/account/tokens"
    exit 1
}

# Get project reference (optional, can be set via env var)
$PROJECT_REF = $env:SUPABASE_PROJECT_REF

# Deploy each function
$SUCCESS_COUNT = 0
$FAILED_FUNCTIONS = @()

foreach ($func in $FUNCTIONS) {
    Write-Host "📦 Deploying $func..." -ForegroundColor Blue
    
    if ($PROJECT_REF) {
        $DEPLOY_CMD = "Invoke-Supabase functions deploy $func --use-api --project-ref $PROJECT_REF"
    } else {
        $DEPLOY_CMD = "Invoke-Supabase functions deploy $func --use-api"
    }
    
    try {
        Invoke-Expression $DEPLOY_CMD
        Write-Host "✅ $func deployed successfully" -ForegroundColor Green
        $SUCCESS_COUNT++
    } catch {
        Write-Host "❌ Failed to deploy $func" -ForegroundColor Red
        $FAILED_FUNCTIONS += $func
    }
    Write-Host ""
}

# Summary
Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor Blue
if ($FAILED_FUNCTIONS.Count -eq 0) {
    Write-Host "✅ All $SUCCESS_COUNT functions deployed successfully!" -ForegroundColor Green
    Write-Host ""
    Write-Host "⚠️  Don't forget to set secrets in Supabase Dashboard:" -ForegroundColor Yellow
    Write-Host "   - SUPABASE_URL"
    Write-Host "   - SUPABASE_ANON_KEY"
    Write-Host "   - SUPABASE_SERVICE_ROLE_KEY"
    exit 0
} else {
    Write-Host "❌ Deployment completed with errors" -ForegroundColor Red
    Write-Host "✅ Successfully deployed: $SUCCESS_COUNT/$($FUNCTIONS.Count)" -ForegroundColor Green
    Write-Host "❌ Failed: $($FAILED_FUNCTIONS -join ', ')" -ForegroundColor Red
    exit 1
}
