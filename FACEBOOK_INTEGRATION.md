# Facebook (Meta) Integration Setup Guide

This guide walks you through setting up Facebook/Meta Ads API integration to automatically sync ad data into your reports.

## Prerequisites

1. A Facebook Developer account
2. A Facebook App with Marketing API access
3. Supabase project with edge functions enabled

## Step 1: Create Facebook App

1. Go to [Facebook Developers](https://developers.facebook.com/)
2. Click **My Apps** → **Create App**
3. Choose **Business** as the app type
4. Fill in app details:
   - **App Name**: YUR Finance (or your preferred name)
   - **App Contact Email**: Your email
5. Click **Create App**

## Step 2: Configure Facebook App

1. In your app dashboard, go to **Settings** → **Basic**
2. Note your **App ID** and **App Secret** (you'll need these later)
3. Click **Add Platform** → **Website**
4. Add your site URL:
   - Development: `http://localhost:5173`
   - Production: `https://yourdomain.com`
5. Go to **Products** → **Marketing API** → **Set Up**
6. Add **Marketing API** to your app

## Step 3: Configure OAuth Redirect URI

1. In Facebook App Settings, go to **Facebook Login** → **Settings**
2. Add **Valid OAuth Redirect URIs**:
   - Development: `http://localhost:5173/auth/facebook/callback`
   - Production: `https://yourdomain.com/auth/facebook/callback`
3. Save changes

## Step 4: Request Permissions

1. Go to **App Review** → **Permissions and Features**
2. Request the following permissions:
   - `ads_read` - Read ads data
   - `ads_management` - Manage ads
   - `business_management` - Access business accounts

**Note**: For development/testing, you can add yourself as a test user in **Roles** → **Test Users** to test without app review.

## Step 5: Configure Environment Variables

### Frontend (.env)

Add to your `.env` file:

```env
VITE_FACEBOOK_APP_ID=your_facebook_app_id
```

### Supabase Edge Functions

Set these secrets in Supabase Dashboard (Project Settings → Edge Functions → Secrets):

```bash
FACEBOOK_APP_ID=your_facebook_app_id
FACEBOOK_APP_SECRET=your_facebook_app_secret
FACEBOOK_REDIRECT_URI=https://yourdomain.com/auth/facebook/callback
```

Or use Supabase CLI:

```bash
supabase secrets set FACEBOOK_APP_ID=your_facebook_app_id
supabase secrets set FACEBOOK_APP_SECRET=your_facebook_app_secret
supabase secrets set FACEBOOK_REDIRECT_URI=https://yourdomain.com/auth/facebook/callback
```

## Step 6: Deploy Edge Functions

Deploy the Facebook integration edge functions:

```bash
supabase functions deploy facebook-oauth
supabase functions deploy facebook-sync
supabase functions deploy facebook-accounts
```

Or use the deployment script if available:

```bash
npm run supabase:deploy
```

## Step 7: Test the Integration

1. Go to **Client Reports** → Select a report → **Report Data** tab
2. Click **Sync from Facebook**
3. Click **Connect Facebook**
4. Authorize the app in Facebook
5. You'll be redirected back to your app
6. Select a date range and click **Sync Data**

## How It Works

1. **OAuth Flow**: Users connect their Facebook account via OAuth
2. **Token Storage**: Access tokens are encrypted and stored in `ads_connections` table
3. **Data Sync**: The sync function fetches insights from Facebook Marketing API
4. **Data Mapping**: Facebook data is transformed to match your report metrics format:
   - `spend` → report spend
   - `impressions` → report impressions
   - `clicks` → report clicks
   - `purchases` → report conversions
   - `purchase_value` → report revenue
   - Additional metrics stored in `extraMetrics` JSON field

## Data Sync Details

The sync function fetches data at the **ad level** with daily breakdowns. It includes:

- Campaign, Ad Set, and Ad names
- Spend, Impressions, Clicks
- Conversions (purchases)
- Revenue (purchase values)
- Additional metrics (leads, messages) in `extraMetrics`

Data is upserted based on:
- Report ID
- Date
- Platform (meta)
- Campaign name

## Troubleshooting

### "Facebook app credentials not configured"
- Make sure you've set `FACEBOOK_APP_ID` and `FACEBOOK_APP_SECRET` in Supabase secrets

### "Failed to exchange code for token"
- Check that your redirect URI matches exactly in Facebook App settings
- Verify your App ID and App Secret are correct

### "Failed to fetch data from Facebook API"
- Check that the user has granted necessary permissions
- Verify the ad account has data for the selected date range
- Check that the access token hasn't expired (tokens last 60 days)

### "Connection not found or invalid"
- Make sure you're using the correct connection ID
- Verify the connection is in "connected" state

## Security Notes

- Access tokens are encrypted before storage (currently using base64, upgrade to proper encryption in production)
- Tokens are stored per user and per ad account
- Users can only access their own connections
- RLS policies ensure data isolation

## Next Steps

- Add support for other platforms (Google Ads, TikTok, etc.)
- Implement automatic daily syncs
- Add webhook support for real-time updates
- Add data validation and error handling improvements
