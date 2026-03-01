// Supabase Edge Function: admin-send-notification
// Admin-only endpoint to send notifications (in-app + email)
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
    const { userIds, userEmails, planFilter, title, body: notificationBody, kind, data, sendEmail: shouldSendEmail } = body;

    if (!title || !notificationBody) {
      return new Response(JSON.stringify({ error: 'Missing title or body' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Determine recipient list
    let recipientUserIds: string[] = [];

    if (userIds && Array.isArray(userIds)) {
      recipientUserIds = userIds;
    } else if (userEmails && Array.isArray(userEmails)) {
      // Get user IDs from emails
      const { data: authUsers } = await adminClient.auth.admin.listUsers();
      const idMap = new Map<string, string>();
      (authUsers?.users || []).forEach((u: any) => {
        if (u.email && userEmails.includes(u.email.toLowerCase())) {
          idMap.set(u.email.toLowerCase(), u.id);
        }
      });
      recipientUserIds = Array.from(idMap.values());
    } else if (planFilter) {
      // Get users by plan
      const { data: subs } = await adminClient
        .from('user_subscriptions')
        .select('user_id')
        .eq('plan', planFilter)
        .eq('status', 'active');

      recipientUserIds = (subs || []).map((s: any) => s.user_id);
    } else {
      return new Response(JSON.stringify({ error: 'Must provide userIds, userEmails, or planFilter' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (recipientUserIds.length === 0) {
      return new Response(JSON.stringify({ error: 'No recipients found' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Get user emails for email sending
    const { data: authUsers } = await adminClient.auth.admin.listUsers();
    const emailMap = new Map<string, string>();
    (authUsers?.users || []).forEach((u: any) => {
      if (u.email && recipientUserIds.includes(u.id)) {
        emailMap.set(u.id, u.email);
      }
    });

    // Insert notifications
    const notifications = recipientUserIds.map((userId) => ({
      user_id: userId,
      title,
      body: notificationBody,
      kind: kind || 'admin',
      data: data || null,
      created_by_admin_user_id: caller.id,
    }));

    const { error: insertError } = await adminClient
      .from('user_notifications')
      .insert(notifications);

    if (insertError) {
      throw insertError;
    }

    let emailSentCount = 0;
    let emailFailedCount = 0;

    // Send emails if requested
    if (shouldSendEmail) {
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
              .footer { text-align: center; margin-top: 20px; color: #6b7280; font-size: 12px; }
            </style>
          </head>
          <body>
            <div class="container">
              <div class="header">
                <h1>YUR Finance</h1>
                <p>Notification</p>
              </div>
              <div class="content">
                <h2>${title}</h2>
                <div>${notificationBody.replace(/\n/g, '<br>')}</div>
              </div>
              <div class="footer">
                <p>This email was sent by YUR Finance</p>
              </div>
            </div>
          </body>
        </html>
      `;

      for (const userId of recipientUserIds) {
        const email = emailMap.get(userId);
        if (!email) continue;

        try {
          const emailResult = await sendEmail({
            to: email,
            subject: title,
            html: emailHtml,
          });

          // Log successful email
          await adminClient.from('email_log').insert({
            direction: 'admin_to_user',
            to_email: email,
            from_label: 'Admin',
            subject: title,
            provider_message_id: emailResult.id,
            status: 'sent',
            meta: { sent_by_admin: caller.id, notification: true },
          });

          emailSentCount++;
        } catch (error: any) {
          // Log failed email
          await adminClient.from('email_log').insert({
            direction: 'admin_to_user',
            to_email: email,
            from_label: 'Admin',
            subject: title,
            status: 'failed',
            error: error.message,
            meta: { sent_by_admin: caller.id, notification: true },
          });

          emailFailedCount++;
          console.error(`Failed to send notification email to ${email}:`, error);
        }
      }
    }

    // Get actor email for audit log
    const actorEmail = caller.email || null;

    // Log to admin audit
    await adminClient.from('admin_audit_log').insert({
      actor_user_id: caller.id,
      actor_email: actorEmail,
      target_user_id: null, // Notifications can target multiple users
      target_email: null,
      scope: 'notification',
      action: 'send_notification',
      details: {
        recipients_count: recipientUserIds.length,
        email_sent: emailSentCount,
        email_failed: emailFailedCount,
        title,
        kind: kind || 'admin',
        send_email: shouldSendEmail || false,
      },
      ts: new Date().toISOString(),
    });

    return new Response(
      JSON.stringify({
        success: true,
        message: `Notifications sent`,
        notifications_created: recipientUserIds.length,
        emails_sent: emailSentCount,
        emails_failed: emailFailedCount,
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
