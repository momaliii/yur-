// Supabase Edge Function: admin-subscriptions-bulk
// Bulk set subscription plans for multiple users (admin-only)
//
// Required secrets:
// - SUPABASE_URL
// - SUPABASE_ANON_KEY
// - SUPABASE_SERVICE_ROLE_KEY

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

Deno.serve(async (req) => {
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  };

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
    const { data: adminRow } = await adminClient
      .from('admin_users')
      .select('user_id')
      .eq('user_id', caller.id)
      .maybeSingle();
    if (!adminRow) {
      return new Response(JSON.stringify({ error: 'Forbidden' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json();
    const { plan, targetUserIds } = body;

    if (!plan || !Array.isArray(targetUserIds) || targetUserIds.length === 0) {
      return new Response(JSON.stringify({ error: 'Missing plan or targetUserIds' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (!['free', 'pro'].includes(plan)) {
      return new Response(JSON.stringify({ error: 'Invalid plan' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const actorEmail = caller.email || null;
    const now = new Date().toISOString();
    const rows = targetUserIds.map((userId) => ({
      user_id: userId,
      plan,
      status: 'active',
      updated_at: now,
    }));

    // Upsert subscriptions
    const { data, error } = await adminClient
      .from('user_subscriptions')
      .upsert(rows, { onConflict: 'user_id' })
      .select();

    if (error) throw error;

    // Get sample emails for audit
    const sampleEmails = [];
    for (const userId of targetUserIds.slice(0, 5)) {
      try {
        const { data: userData } = await adminClient.auth.admin.getUserById(userId);
        if (userData?.user?.email) {
          sampleEmails.push(userData.user.email);
        }
      } catch {
        // Skip
      }
    }

    // Log to admin_audit_log
    await adminClient
      .from('admin_audit_log')
      .insert({
        actor_user_id: caller.id,
        actor_email: actorEmail,
        target_user_id: null,
        target_email: null,
        scope: 'subscription',
        action: 'bulk_set_plan',
        details: {
          plan,
          targetUserIds,
          targetCount: targetUserIds.length,
          successCount: data?.length || 0,
          sampleEmails,
        },
        ts: new Date().toISOString(),
      });

    return new Response(
      JSON.stringify({
        success: true,
        processed: data?.length || 0,
        plan,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (e) {
    return new Response(
      JSON.stringify({ error: e?.message || String(e) }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});
