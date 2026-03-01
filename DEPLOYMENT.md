# YUR Finance SaaS Deployment Guide

This guide walks you through deploying YUR Finance as a true SaaS application accessible from anywhere.

## Prerequisites

- A Supabase account (sign up at https://supabase.com)
- A Netlify account (sign up at https://netlify.com) - or use Vercel/Cloudflare Pages
- Node.js 18+ installed locally
- Git repository (optional but recommended)

## Step 1: Set Up Supabase Project

### 1.1 Create Supabase Project

1. Go to https://supabase.com/dashboard
2. Click "New Project"
3. Fill in:
   - **Name**: YUR Finance (or your preferred name)
   - **Database Password**: Choose a strong password (save it!)
   - **Region**: Choose closest to your users
   - **Pricing Plan**: Start with Free tier

### 1.2 Run Database Schema

1. In your Supabase project dashboard, go to **SQL Editor**
2. Click **New Query**
3. Copy the entire contents of `supabase/schema.sql`
4. Paste into the SQL Editor
5. Click **Run** (or press Cmd/Ctrl + Enter)
6. Wait for all tables, RLS policies, and functions to be created

**Note**: If you encounter PostgREST schema cache errors (table/column not found), run `supabase/fix_postgrest_case.sql` in the SQL Editor.

### 1.3 Configure Authentication

1. Go to **Authentication** → **URL Configuration**
2. Set **Site URL** to your production domain:
   - Initially: `https://your-app-name.netlify.app` (or your Netlify URL)
   - Later: `https://yourdomain.com` (if using custom domain)
3. Add **Redirect URLs**:
   ```
   https://your-app-name.netlify.app/auth/callback
   https://your-app-name.netlify.app/update-password
   https://yourdomain.com/auth/callback
   https://yourdomain.com/update-password
   ```
4. (Optional) Configure email templates in **Authentication** → **Email Templates**

### 1.4 Get API Keys

1. Go to **Project Settings** → **API**
2. Copy these values (you'll need them for Netlify):
   - **Project URL** → `VITE_SUPABASE_URL`
   - **anon public** key → `VITE_SUPABASE_ANON_KEY`

## Step 2: Deploy Edge Functions

### 2.1 Install Supabase CLI

```bash
npm install -g supabase
```

### 2.2 Authenticate

```bash
supabase login
```

This will open your browser to authenticate.

### 2.3 Link Your Project

```bash
supabase link --project-ref your-project-ref
```

Find your project ref in Supabase Dashboard → Project Settings → General → Reference ID

### 2.4 Set Function Secrets

In Supabase Dashboard → **Edge Functions** → **Secrets**, add:

- `SUPABASE_URL` = Your project URL (from Step 1.4)
- `SUPABASE_ANON_KEY` = Your anon key (from Step 1.4)
- `SUPABASE_SERVICE_ROLE_KEY` = Your service_role key (from Project Settings → API → service_role secret)

**⚠️ Important**: Never expose the service_role key in your frontend code!

### 2.5 Deploy Functions

```bash
npm run supabase:deploy
```

Or deploy individually:
```bash
supabase functions deploy admin-users
supabase functions deploy admin-stats
supabase functions deploy admin-user-action
supabase functions deploy admin-impersonate
supabase functions deploy admin-user-data
supabase functions deploy admin-audit
supabase functions deploy client-report-public
supabase functions deploy client-report-chat
```

## Step 3: Deploy Frontend to Netlify

### 3.1 Option A: Deploy via Git (Recommended)

1. Push your code to GitHub/GitLab/Bitbucket
2. Go to https://app.netlify.com
3. Click **Add new site** → **Import an existing project**
4. Connect your Git provider and select the repository
5. Configure build settings:
   - **Build command**: `npm run build`
   - **Publish directory**: `dist`
6. Click **Show advanced** → **New variable**
   - Add `VITE_SUPABASE_URL` = (your Supabase project URL)
   - Add `VITE_SUPABASE_ANON_KEY` = (your Supabase anon key)
7. Click **Deploy site**

### 3.2 Option B: Deploy via Netlify CLI

```bash
# Install Netlify CLI
npm install -g netlify-cli

# Login
netlify login

# Deploy
netlify deploy --prod
```

Set environment variables in Netlify Dashboard → Site Settings → Environment Variables

### 3.3 Option C: Drag & Drop (Quick Test)

1. Build locally: `npm run build`
2. Go to https://app.netlify.com/drop
3. Drag the `dist` folder
4. Set environment variables in Site Settings → Environment Variables

#### Important: Fix “Page not found” on deep links (SPA routing)

If you open a direct URL like `/app`, Netlify must rewrite it to `/index.html` so React Router can handle the route.

This repo includes a Netlify redirect rule via `public/_redirects` (it gets copied into `dist/_redirects` during `npm run build`).

If you ever see a Netlify **Page not found (404)** when visiting `/app`:

1. Confirm `dist/_redirects` exists after building.
2. Re-upload the **new** `dist` folder via Netlify Drop (or redeploy).

The redirect rule should be:

```
/*    /index.html   200
```

## Step 4: Configure Custom Domain (Optional)

1. In Netlify Dashboard → **Domain settings**
2. Click **Add custom domain**
3. Follow Netlify's DNS instructions
4. Update Supabase Auth redirect URLs to include your custom domain

## Step 5: Post-Deployment Verification

### ✅ Test Checklist

- [ ] **Sign Up**: Create a new account
- [ ] **Sign In**: Log in with credentials
- [ ] **Data Persistence**: Create a client/income/expense, log out, log back in - data should persist
- [ ] **Password Reset**: 
  - Request reset email
  - Click link in email
  - Should redirect to `/update-password`
  - Update password successfully
- [ ] **Multi-Device**: Log in on another device/browser - same data should appear
- [ ] **Admin Panel**: Only accessible to users in `admin_users` table
- [ ] **Public Share**: Test shared report link (if using client reports feature)

### Troubleshooting

**Issue**: "Missing Supabase env vars" warning
- **Solution**: Ensure `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are set in Netlify environment variables

**Issue**: Auth redirects not working
- **Solution**: Verify redirect URLs in Supabase Auth settings match your deployed domain

**Issue**: Edge Functions return 401/403
- **Solution**: Check function secrets are set correctly in Supabase Dashboard

**Issue**: RLS policies blocking queries
- **Solution**: Verify user is authenticated (`auth.uid()` is not null) and policies are correct

## Step 6: Create Admin User (Optional)

To grant admin access to a user:

1. In Supabase Dashboard → **Table Editor** → `admin_users`
2. Click **Insert row**
3. Add:
   - `user_id`: The UUID of the user (from `auth.users` table)
   - `created_at`: Current timestamp
4. Save

Or use SQL:
```sql
INSERT INTO admin_users (user_id)
VALUES ('user-uuid-here');
```

## Architecture Overview

```
┌─────────────┐
│   Browser   │
└──────┬──────┘
       │
       ▼
┌─────────────┐     ┌──────────────┐
│   Netlify   │────▶│   Supabase   │
│  (Frontend) │     │  (Backend)   │
└─────────────┘     └──────────────┘
                            │
                            ├── Auth (Email/Password)
                            ├── Database (PostgreSQL + RLS)
                            └── Edge Functions
```

## Security Notes

- ✅ RLS policies ensure users can only access their own data
- ✅ Admin functions require JWT verification (`verify_jwt = true`)
- ✅ Service role key is only used server-side (Edge Functions)
- ✅ Anon key is safe to expose in frontend (protected by RLS)
- ⚠️ Never commit `.env` files with real keys
- ⚠️ Never expose service_role key in frontend code

## Next Steps

- Set up monitoring/analytics (optional)
- Configure email templates for better UX
- Set up automated backups
- Consider upgrading Supabase plan as you scale
- Add custom domain SSL (automatic with Netlify)

---

**Need Help?** Check the [Supabase Docs](https://supabase.com/docs) or [Netlify Docs](https://docs.netlify.com/)
