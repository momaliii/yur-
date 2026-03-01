// Supabase Edge Function: admin-tool-locks-bulk
// Bulk create or remove tool locks for multiple users (admin-only)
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
    const { mode, targetUserIds, tool_key, locked_until, reason } = body;

    if (!mode || !Array.isArray(targetUserIds) || targetUserIds.length === 0 || !tool_key) {
      return new Response(JSON.stringify({ error: 'Missing mode, targetUserIds, or tool_key' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (!['create', 'remove'].includes(mode)) {
      return new Response(JSON.stringify({ error: 'Invalid mode' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const actorEmail = caller.email || null;
    let processed = 0;
    let errors = [];

    if (mode === 'create') {
      if (!locked_until) {
        return new Response(JSON.stringify({ error: 'Missing locked_until for create mode' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const rows = targetUserIds.map((userId) => ({
        user_id: userId,
        tool_key,
        locked_until: new Date(locked_until).toISOString(),
        reason: reason || null,
      }));

      const { data, error } = await adminClient
        .from('tool_locks')
        .insert(rows)
        .select();

      if (error) {
        throw error;
      }
      processed = data?.length || 0;
    } else if (mode === 'remove') {
      // Remove active locks matching tool_key for selected users
      const { data, error } = await adminClient
        .from('tool_locks')
        .delete()
        .in('user_id', targetUserIds)
        .eq('tool_key', tool_key)
        .gt('locked_until', new Date().toISOString())
        .select();

      if (error) {
        throw error;
      }
      processed = data?.length || 0;
    }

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
        scope: 'tool_locks',
        action: `bulk_${mode}_tool_lock`,
        details: {
          mode,
          tool_key,
          targetUserIds,
          targetCount: targetUserIds.length,
          processed,
          locked_until: mode === 'create' ? locked_until : undefined,
          reason: mode === 'create' ? reason : undefined,
          sampleEmails,
        },
        ts: new Date().toISOString(),
      });

    return new Response(
      JSON.stringify({
        success: true,
        processed,
        mode,
        tool_key,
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
