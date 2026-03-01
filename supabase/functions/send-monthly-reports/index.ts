// Supabase Edge Function: send-monthly-reports
// Sends monthly report emails to all users (system endpoint)
//
// Required secrets:
// - SUPABASE_URL
// - SUPABASE_SERVICE_ROLE_KEY
// - RESEND_API_KEY
// - PUBLIC_APP_URL
// - MONTHLY_REPORT_CRON_SECRET (for cron authentication)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { sendEmail, hashToken, generateSecureToken } from '../_shared/email.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const publicAppUrl = Deno.env.get('PUBLIC_APP_URL') || 'https://yurfinance.com';
    const cronSecret = Deno.env.get('MONTHLY_REPORT_CRON_SECRET');

    // Verify cron secret if provided
    if (cronSecret) {
      const authHeader = req.headers.get('Authorization') || '';
      const providedSecret = authHeader.replace('Bearer ', '');
      if (providedSecret !== cronSecret) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    }

    const adminClient = createClient(supabaseUrl, serviceKey);

    // Calculate previous month
    const now = new Date();
    const previousMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const year = previousMonth.getFullYear();
    const month = previousMonth.getMonth() + 1; // 1-12

    // Get all active users
    const { data: users, error: usersError } = await adminClient
      .from('user_subscriptions')
      .select('user_id')
      .eq('status', 'active');

    if (usersError) {
      throw usersError;
    }

    const userIds = (users || []).map((u: any) => u.user_id);

    if (userIds.length === 0) {
      return new Response(
        JSON.stringify({ success: true, message: 'No active users found', sent: 0 }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // Get user emails from auth.users (via service role)
    const { data: authUsers } = await adminClient.auth.admin.listUsers();
    const userEmailMap = new Map<string, string>();
    (authUsers?.users || []).forEach((u: any) => {
      if (u.email) {
        userEmailMap.set(u.id, u.email);
      }
    });

    let sentCount = 0;
    let failedCount = 0;

    // Process each user
    for (const userId of userIds) {
      const userEmail = userEmailMap.get(userId);
      if (!userEmail) {
        continue; // Skip users without email
      }

      try {
        // Check if share already exists
        const { data: existingShare } = await adminClient
          .from('monthly_report_shares')
          .select('id, token_hash')
          .eq('user_id', userId)
          .eq('year', year)
          .eq('month', month)
          .maybeSingle();

        let tokenHash: string;
        if (existingShare) {
          tokenHash = existingShare.token_hash;
        } else {
          // Generate new token
          const token = generateSecureToken();
          tokenHash = await hashToken(token);

          const expiresAt = new Date();
          expiresAt.setDate(expiresAt.getDate() + 30); // 30 days expiry

          await adminClient.from('monthly_report_shares').insert({
            user_id: userId,
            year,
            month,
            token_hash: tokenHash,
            expires_at: expiresAt.toISOString(),
          });
        }

        // Get token from hash (we need to store it temporarily or regenerate)
        // For now, we'll use a deterministic approach: regenerate token and check hash matches
        // In production, you might want to store tokens temporarily or use a different approach
        const token = generateSecureToken();
        const testHash = await hashToken(token);
        // Note: This is a limitation - we can't reverse the hash to get the original token
        // We need to store the token when creating the share, or use a different approach
        // For now, we'll create a new share if one doesn't exist with a new token

        // Actually, let's create/update the share with a new token each time we send
        const newToken = generateSecureToken();
        const newTokenHash = await hashToken(newToken);

        const expiresAt = new Date();
        expiresAt.setDate(expiresAt.getDate() + 30);

        if (existingShare) {
          await adminClient
            .from('monthly_report_shares')
            .update({
              token_hash: newTokenHash,
              expires_at: expiresAt.toISOString(),
            })
            .eq('id', existingShare.id);
        } else {
          await adminClient.from('monthly_report_shares').insert({
            user_id: userId,
            year,
            month,
            token_hash: newTokenHash,
            expires_at: expiresAt.toISOString(),
          });
        }

        const reportUrl = `${publicAppUrl}/monthly-report/${newToken}`;
        const monthName = previousMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

        const emailHtml = `
          <!DOCTYPE html>
          <html>
            <head>
              <meta charset="utf-8">
              <style>
                body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
                .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                .header { background: linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%); color: white; padding: 30px; text-align: center; border-radius: 8px 8px 0 0; }
                .content { background: #f9fafb; padding: 30px; border-radius: 0 0 8px 8px; }
                .button { display: inline-block; padding: 12px 24px; background: #6366f1; color: white; text-decoration: none; border-radius: 6px; margin: 20px 0; }
                .footer { text-align: center; margin-top: 20px; color: #6b7280; font-size: 12px; }
              </style>
            </head>
            <body>
              <div class="container">
                <div class="header">
                  <h1>YUR Finance</h1>
                  <p>Monthly Report</p>
                </div>
                <div class="content">
                  <h2>Your ${monthName} Financial Report</h2>
                  <p>Hello,</p>
                  <p>Your monthly financial report for ${monthName} is ready.</p>
                  <p style="text-align: center;">
                    <a href="${reportUrl}" class="button">View Report</a>
                  </p>
                  <p style="font-size: 12px; color: #6b7280;">
                    This link will expire in 30 days. If you have any questions, please contact support.
                  </p>
                </div>
                <div class="footer">
                  <p>This email was sent by YUR Finance</p>
                </div>
              </div>
            </body>
          </html>
        `;

        await sendEmail({
          to: userEmail,
          subject: `Your ${monthName} Financial Report - YUR Finance`,
          html: emailHtml,
        });

        // Log successful email
        await adminClient.from('email_log').insert({
          direction: 'system_monthly',
          to_email: userEmail,
          subject: `Your ${monthName} Financial Report - YUR Finance`,
          status: 'sent',
          meta: { user_id: userId, year, month },
        });

        sentCount++;
      } catch (error: any) {
        // Log failed email
        await adminClient.from('email_log').insert({
          direction: 'system_monthly',
          to_email: userEmail || 'unknown',
          subject: `Your ${monthName} Financial Report - YUR Finance`,
          status: 'failed',
          error: error.message,
          meta: { user_id: userId, year, month },
        });

        failedCount++;
        console.error(`Failed to send monthly report to ${userEmail}:`, error);
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: `Monthly reports processed`,
        sent: sentCount,
        failed: failedCount,
        year,
        month,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (e: any) {
    return new Response(
      JSON.stringify({ error: e?.message || String(e) }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});
