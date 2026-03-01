// Supabase Edge Function: admin-users
// Returns a list of auth users (admin-only).
//
// Required secrets:
// - SUPABASE_URL
// - SUPABASE_ANON_KEY
// - SUPABASE_SERVICE_ROLE_KEY
//
// Deploy (example):
// supabase functions deploy admin-users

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

    // Client with caller's JWT, to identify the user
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

    // Service role client for admin APIs + bypass RLS
    const adminClient = createClient(supabaseUrl, serviceKey);

    // Verify caller is an admin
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
    const searchEmail = url.searchParams.get('email') || '';
    const page = parseInt(url.searchParams.get('page') || '1', 10);
    const perPage = Math.min(parseInt(url.searchParams.get('perPage') || '50', 10), 200);

    const { data, error } = await adminClient.auth.admin.listUsers({
      page,
      perPage,
    });
    if (error) throw error;

    let users = data?.users || [];
    
    // Filter by email if provided
    if (searchEmail) {
      const searchLower = searchEmail.toLowerCase();
      users = users.filter((u) => 
        u.email?.toLowerCase().includes(searchLower)
      );
    }

    // Include disabled/banned status
    const enrichedUsers = users.map((u) => {
      // User is disabled if banned_until exists and is in the future
      const isBanned = u.banned_until !== null && u.banned_until !== undefined && new Date(u.banned_until) > new Date();
      return {
        ...u,
        isDisabled: isBanned,
        isBanned: isBanned,
      };
    });

    return new Response(
      JSON.stringify({ 
        users: enrichedUsers,
        page,
        perPage,
        total: enrichedUsers.length,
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

