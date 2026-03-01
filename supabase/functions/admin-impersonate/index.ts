// Supabase Edge Function: admin-impersonate
// Returns a short-lived impersonation token for admin UI to fetch target user data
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
    const { targetUserId } = body;

    if (!targetUserId) {
      return new Response(JSON.stringify({ error: 'Missing targetUserId' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Generate a short-lived JWT for the target user (15 minutes)
    // Using service role to generate a token
    const { data: targetUser } = await adminClient.auth.admin.getUserById(targetUserId);
    if (!targetUser?.user) {
      return new Response(JSON.stringify({ error: 'Target user not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Create impersonation session (15 minutes)
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    
    const { data: sessionData, error: sessionError } = await adminClient
      .from('admin_impersonation_sessions')
      .insert({
        actor_user_id: caller.id,
        target_user_id: targetUserId,
        expires_at: expiresAt,
      })
      .select('id')
      .single();
    
    if (sessionError || !sessionData) {
      throw new Error(`Failed to create impersonation session: ${sessionError?.message || 'Unknown error'}`);
    }

    const sessionId = sessionData.id;

    // Get emails for audit log
    const actorEmail = caller.email || null;
    const targetEmail = targetUser.user.email || null;

    // Log impersonation start
    await adminClient
      .from('admin_audit_log')
      .insert({
        actor_user_id: caller.id,
        actor_email: actorEmail,
        target_user_id: targetUserId,
        target_email: targetEmail,
        scope: 'impersonation',
        action: 'start_impersonation',
        details: { sessionId, expiresAt },
        ts: new Date().toISOString(),
      });

    return new Response(
      JSON.stringify({ 
        success: true,
        impersonationToken: {
          sessionId,
          targetUserId,
          targetEmail: targetUser.user.email,
          actorUserId: caller.id,
          expiresAt,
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
