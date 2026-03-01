# Client Reports Feature Setup

## Database Migration Required

The client reports feature requires new database tables. You need to run the updated schema in Supabase:

1. Open your Supabase project dashboard
2. Go to SQL Editor
3. Run the updated `supabase/schema.sql` file (or just the new tables section)

The new tables are:
- `client_contracts`
- `client_reports`
- `client_report_layout`
- `client_report_metrics`
- `client_report_shares`
- `ads_connections`

## Edge Functions Deployment

Deploy the new edge functions:

```bash
supabase functions deploy client-report-public
supabase functions deploy client-report-chat
```

Or use the deployment script:
```bash
npm run supabase:deploy
```

## Required Secrets

Set these secrets in Supabase (Project Settings → Edge Functions → Secrets):

- `SUPABASE_URL` - Your Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY` - Your service role key
- `OPENAI_API_KEY` - OpenAI API key for AI chat (server-side)

## Testing

1. Create a client report: Navigate to "Client Reports" in the sidebar
2. Add metrics manually or via CSV import
3. Generate a share link
4. Test the public share page: `/share/:token`
5. Test AI chat on the public report page

## Troubleshooting

If you see 400 errors for the new tables:
- The tables don't exist yet - run the schema migration
- Check that RLS policies are correctly set up
- Verify your user has the correct permissions
