// Supabase Edge Function: admin-users-export
// Export users to CSV (admin-only)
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
    const { targetUserIds } = body;

    if (!Array.isArray(targetUserIds) || targetUserIds.length === 0) {
      return new Response(JSON.stringify({ error: 'Missing targetUserIds' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Fetch users
    const users = [];
    for (const userId of targetUserIds) {
      try {
        const { data: userData } = await adminClient.auth.admin.getUserById(userId);
        if (userData?.user) {
          users.push(userData.user);
        }
      } catch {
        // Skip errors
      }
    }

    // Fetch subscriptions
    const { data: subsData } = await adminClient
      .from('user_subscriptions')
      .select('user_id,plan,status')
      .in('user_id', targetUserIds);

    const subsMap = {};
    (subsData || []).forEach((row) => {
      subsMap[row.user_id] = row;
    });

    // Generate CSV
    const headers = ['Email', 'User ID', 'Plan', 'Status', 'Created', 'Last Sign In', 'Email Confirmed', 'Phone'];
    const rows = users.map((u) => {
      const sub = subsMap[u.id];
      const isBanned = u.banned_until !== null && u.banned_until !== undefined && new Date(u.banned_until) > new Date();
      return [
        u.email || '',
        u.id,
        (sub?.plan || 'free').toUpperCase(),
        isBanned ? 'Disabled' : 'Active',
        u.created_at ? new Date(u.created_at).toISOString() : '',
        u.last_sign_in_at ? new Date(u.last_sign_in_at).toISOString() : '',
        u.email_confirmed_at ? 'Yes' : 'No',
        u.phone || '',
      ];
    });

    const csv = [headers, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');

    // Log export to audit
    const actorEmail = caller.email || null;
    await adminClient
      .from('admin_audit_log')
      .insert({
        actor_user_id: caller.id,
        actor_email: actorEmail,
        target_user_id: null,
        target_email: null,
        scope: 'export',
        action: 'export_users_csv',
        details: {
          targetUserIds,
          count: users.length,
        },
        ts: new Date().toISOString(),
      });

    return new Response(csv, {
      headers: {
        ...corsHeaders,
        'Content-Type': 'text/csv',
        'Content-Disposition': `attachment; filename="users_export_${new Date().toISOString().split('T')[0]}.csv"`,
      },
    });
  } catch (e) {
    return new Response(
      JSON.stringify({ error: e?.message || String(e) }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});
