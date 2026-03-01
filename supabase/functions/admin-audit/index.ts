// Supabase Edge Function: admin-audit
// List admin audit events (admin-only)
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

  // Only allow GET requests
  if (req.method !== 'GET') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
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

    const url = new URL(req.url);
    const page = parseInt(url.searchParams.get('page') || '1', 10);
    const perPage = Math.min(parseInt(url.searchParams.get('perPage') || '50', 10), 200);
    const actorUserId = url.searchParams.get('actorUserId') || null;
    const targetUserId = url.searchParams.get('targetUserId') || null;
    const scope = url.searchParams.get('scope') || null;
    const action = url.searchParams.get('action') || null;

    let query = adminClient
      .from('admin_audit_log')
      .select('*', { count: 'exact' })
      .order('ts', { ascending: false });

    if (actorUserId) {
      query = query.eq('actor_user_id', actorUserId);
    }
    if (targetUserId) {
      query = query.eq('target_user_id', targetUserId);
    }
    if (scope) {
      query = query.eq('scope', scope);
    }
    if (action) {
      query = query.eq('action', action);
    }

    const from = (page - 1) * perPage;
    const to = from + perPage - 1;

    const { data, error, count } = await query.range(from, to);
    if (error) throw error;

    // Use stored emails (no N+1 queries needed)
    const enriched = (data || []).map((log) => ({
      ...log,
      actorEmail: log.actor_email || log.actor_user_id,
      targetEmail: log.target_email || log.target_user_id || null,
    }));

    return new Response(
      JSON.stringify({
        success: true,
        data: enriched,
        pagination: {
          page,
          perPage,
          total: count || 0,
          totalPages: Math.ceil((count || 0) / perPage),
        },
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
