// Supabase Edge Function: admin-send-email
// Admin-only endpoint to send emails to users
//
// Required secrets:
// - SUPABASE_URL
// - SUPABASE_ANON_KEY
// - SUPABASE_SERVICE_ROLE_KEY
// - RESEND_API_KEY

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { sendEmail, isAdmin } from '../_shared/email.ts';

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
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const authHeader = req.headers.get('Authorization') || '';
    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: userData } = await callerClient.auth.getUser();
    const caller = userData?.user;
    if (!caller) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceKey);

    // Verify admin
    if (!(await isAdmin(adminClient, caller.id))) {
      return new Response(JSON.stringify({ error: 'Forbidden' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json();
    const { userIds, userEmails, planFilter, subject, html, fromLabel } = body;

    if (!subject || !html) {
      return new Response(JSON.stringify({ error: 'Missing subject or html' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Determine recipient list
    let recipients: string[] = [];

    if (userEmails && Array.isArray(userEmails)) {
      recipients = userEmails;
    } else if (userIds && Array.isArray(userIds)) {
      // Get emails for user IDs
      const { data: authUsers } = await adminClient.auth.admin.listUsers();
      const emailMap = new Map<string, string>();
      (authUsers?.users || []).forEach((u: any) => {
        if (u.email && userIds.includes(u.id)) {
          emailMap.set(u.id, u.email);
        }
      });
      recipients = Array.from(emailMap.values());
    } else if (planFilter) {
      // Get users by plan
      const { data: subs } = await adminClient
        .from('user_subscriptions')
        .select('user_id')
        .eq('plan', planFilter)
        .eq('status', 'active');

      const subUserIds = (subs || []).map((s: any) => s.user_id);
      const { data: authUsers } = await adminClient.auth.admin.listUsers();
      const emailMap = new Map<string, string>();
      (authUsers?.users || []).forEach((u: any) => {
        if (u.email && subUserIds.includes(u.id)) {
          emailMap.set(u.id, u.email);
        }
      });
      recipients = Array.from(emailMap.values());
    } else {
      return new Response(JSON.stringify({ error: 'Must provide userIds, userEmails, or planFilter' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (recipients.length === 0) {
      return new Response(JSON.stringify({ error: 'No recipients found' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    let sentCount = 0;
    let failedCount = 0;

    // Send emails
    for (const email of recipients) {
      try {
        const emailResult = await sendEmail({
          to: email,
          subject,
          html,
          from: fromLabel,
        });

        // Log successful email
        await adminClient.from('email_log').insert({
          direction: 'admin_to_user',
          to_email: email,
          from_label: fromLabel || 'Admin',
          subject,
          provider_message_id: emailResult.id,
          status: 'sent',
          meta: { sent_by_admin: caller.id },
        });

        sentCount++;
      } catch (error: any) {
        // Log failed email
        await adminClient.from('email_log').insert({
          direction: 'admin_to_user',
          to_email: email,
          from_label: fromLabel || 'Admin',
          subject,
          status: 'failed',
          error: error.message,
          meta: { sent_by_admin: caller.id },
        });

        failedCount++;
        console.error(`Failed to send email to ${email}:`, error);
      }
    }

    // Log to admin audit
    await adminClient.from('admin_audit_log').insert({
      actor_user_id: caller.id,
      scope: 'email',
      action: 'send_email',
      details: {
        recipients_count: recipients.length,
        sent_count: sentCount,
        failed_count: failedCount,
        subject,
        filter: { userIds, userEmails, planFilter },
      },
      ts: new Date().toISOString(),
    });

    return new Response(
      JSON.stringify({
        success: true,
        message: `Emails processed`,
        sent: sentCount,
        failed: failedCount,
        total: recipients.length,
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
