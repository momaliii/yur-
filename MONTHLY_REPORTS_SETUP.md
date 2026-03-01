# Monthly Reports Setup Guide

This guide explains how to set up automated monthly report emails.

## Overview

Monthly reports are sent automatically to all active users on the 1st of each month. The system uses the `send-monthly-reports` Edge Function which can be triggered via:

1. **GitHub Actions Cron** (recommended)
2. **External cron service** (e.g., cron-job.org, EasyCron)
3. **Supabase pg_cron** (if available on your plan)

## Setup Steps

### 1. Set Environment Variables

In your Supabase project, set the following secrets:

```bash
# Required
RESEND_API_KEY=re_JN1eZjJ2_M8rXLnXtPJk1wthVe5hWqGyj
PUBLIC_APP_URL=https://fastidious-pony-10e472.netlify.app

# For cron authentication (recommended)
MONTHLY_REPORT_CRON_SECRET=your-secure-random-string-here
```

### 2. Option A: GitHub Actions (Recommended)

1. Create a GitHub repository (or use existing)
2. Add the workflow file: `.github/workflows/monthly-reports.yml`
3. Add secrets to your GitHub repository:
   - `MONTHLY_REPORT_CRON_SECRET`: Same value as in Supabase
   - `SUPABASE_URL`: Your Supabase project URL
   - `SUPABASE_ANON_KEY`: Your Supabase anon key

4. The workflow will run automatically on the 1st of each month at 9:00 AM UTC

**Manual Trigger:**
You can also trigger it manually from the GitHub Actions tab.

### 3. Option B: External Cron Service

Use a service like [cron-job.org](https://cron-job.org) or [EasyCron](https://www.easycron.com):

1. Create a new cron job
2. Set schedule: `0 9 1 * *` (1st of each month at 9:00 AM UTC)
3. Set URL: `https://your-project.supabase.co/functions/v1/send-monthly-reports`
4. Set HTTP method: `POST`
5. Add header: `Authorization: Bearer YOUR_MONTHLY_REPORT_CRON_SECRET`
6. Add header: `apikey: YOUR_SUPABASE_ANON_KEY`

### 4. Option C: Supabase pg_cron (If Available)

If your Supabase plan supports pg_cron, you can set up a database function:

```sql
-- Create a function that calls the Edge Function
CREATE OR REPLACE FUNCTION send_monthly_reports_job()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  response text;
BEGIN
  -- Call the Edge Function via HTTP
  SELECT content INTO response
  FROM http_post(
    url := current_setting('app.settings.supabase_url') || '/functions/v1/send-monthly-reports',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || current_setting('app.settings.cron_secret'),
      'apikey', current_setting('app.settings.anon_key')
    )::text,
    content := '{}'::text
  );
END;
$$;

-- Schedule the job (runs on 1st of each month at 9:00 AM UTC)
SELECT cron.schedule(
  'send-monthly-reports',
  '0 9 1 * *',
  $$SELECT send_monthly_reports_job()$$
);
```

## Testing

To test the monthly reports manually:

```bash
curl -X POST \
  -H "Authorization: Bearer YOUR_MONTHLY_REPORT_CRON_SECRET" \
  -H "apikey: YOUR_SUPABASE_ANON_KEY" \
  "https://your-project.supabase.co/functions/v1/send-monthly-reports"
```

Or use the GitHub Actions workflow with "Run workflow" button.

## Monitoring

Check the `email_log` table in Supabase to monitor email delivery:

```sql
SELECT 
  direction,
  to_email,
  subject,
  status,
  error,
  created_at
FROM email_log
WHERE direction = 'system_monthly'
ORDER BY created_at DESC
LIMIT 100;
```

## Troubleshooting

1. **No emails sent**: Check `email_log` table for errors
2. **Authentication failed**: Verify `MONTHLY_REPORT_CRON_SECRET` matches in both places
3. **Function not found**: Ensure Edge Function is deployed: `supabase functions deploy send-monthly-reports`
4. **Resend errors**: Verify `RESEND_API_KEY` is set correctly

## Security Notes

- Never commit `MONTHLY_REPORT_CRON_SECRET` to version control
- Use a strong, random secret (at least 32 characters)
- The cron secret should be different from your Supabase service role key
- Consider rotating the secret periodically
