# Deployment Scripts

This directory contains automated deployment scripts for Supabase Edge Functions.

## Prerequisites

1. **Install Supabase CLI:**
   ```bash
   npm install -g supabase
   ```

2. **Authenticate with Supabase** (choose one method):

   **Option A: Interactive Login (Recommended for local dev)**
   ```bash
   supabase login
   ```
   This will open your browser or prompt for a token.

   **Option B: Use Access Token (Recommended for CI/CD)**
   ```bash
   # Get your access token from: https://supabase.com/dashboard/account/tokens
   export SUPABASE_ACCESS_TOKEN=your-token-here
   npm run supabase:deploy
   ```

3. **Link your project (optional, if not using project-ref):**
   ```bash
   supabase link --project-ref your-project-ref
   ```

## Usage

### Option 1: Using npm script (Recommended)

```bash
npm run supabase:deploy
```

This runs the automated deployment script that deploys all functions sequentially.

### Option 2: Using the shell script directly

**macOS/Linux:**
```bash
bash scripts/deploy-functions.sh
```

**Windows (PowerShell):**
```powershell
.\scripts\deploy-functions.ps1
```

### Option 3: Deploy all functions at once (npm script)

```bash
npm run supabase:deploy:all
```

### Option 4: Deploy individual functions

```bash
supabase functions deploy admin-users
supabase functions deploy admin-stats
supabase functions deploy admin-user-action
supabase functions deploy admin-impersonate
supabase functions deploy admin-user-data
supabase functions deploy admin-audit
```

## Environment Variables

### SUPABASE_ACCESS_TOKEN (Optional)
Your Supabase personal access token. Useful for CI/CD pipelines.
- Get it from: https://supabase.com/dashboard/account/tokens
- The script will automatically login with this token if provided

```bash
export SUPABASE_ACCESS_TOKEN=your-token-here
npm run supabase:deploy
```

### SUPABASE_PROJECT_REF (Optional)
Deploy to a specific project without linking:

```bash
export SUPABASE_PROJECT_REF=your-project-ref
npm run supabase:deploy
```

Or on Windows:
```powershell
$env:SUPABASE_ACCESS_TOKEN="your-token-here"
$env:SUPABASE_PROJECT_REF="your-project-ref"
npm run supabase:deploy
```

### Example: Using Both
```bash
export SUPABASE_ACCESS_TOKEN=sbp_xxxxxxxxxxxxx
export SUPABASE_PROJECT_REF=abcdefghijklmnop
npm run supabase:deploy
```

## Functions Deployed

The script deploys the following Edge Functions:

1. **admin-users** - Lists auth users with search/paging
2. **admin-stats** - Usage metrics
3. **admin-user-action** - Disable/enable, reset password, delete user
4. **admin-impersonate** - Support mode / impersonation tokens
5. **admin-user-data** - Read/write user data with pagination
6. **admin-audit** - List admin audit events

## After Deployment

Don't forget to set secrets in Supabase Dashboard (Settings → Edge Functions → Secrets):

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`

## Troubleshooting

- **"Not logged in"**: Run `supabase login`
- **"Function not found"**: Make sure you're in the project root directory
- **"Project not linked"**: Run `supabase link --project-ref your-project-ref` or set `SUPABASE_PROJECT_REF` env var
