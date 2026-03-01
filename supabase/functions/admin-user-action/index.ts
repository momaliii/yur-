// Supabase Edge Function: admin-user-action
// Admin actions: disable/enable user, reset password, delete user (HARD delete)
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
    const { action, targetUserId, email } = body;

    if (!action || !targetUserId) {
      return new Response(JSON.stringify({ error: 'Missing action or targetUserId' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Capture target email BEFORE mutations (deleteUser removes the user)
    const actorEmail = caller.email || null;
    let targetEmail: string | null = null;
    try {
      const { data: targetUserData } = await adminClient.auth.admin.getUserById(targetUserId);
      targetEmail = targetUserData?.user?.email || null;
    } catch {
      targetEmail = email || null;
    }

    let result;
    let auditAction = '';
    let auditDetails: Record<string, unknown> = { targetUserId };

    switch (action) {
      case 'disable': {
        auditAction = 'disable_user';
        const { data, error } = await adminClient.auth.admin.updateUserById(
          targetUserId,
          { ban_duration: '876000h' } // ~100 years (effectively permanent)
        );
        if (error) throw error;
        result = { success: true, message: 'User disabled' };
        auditDetails.disabled = true;
        break;
      }
      case 'enable': {
        auditAction = 'enable_user';
        const { data, error } = await adminClient.auth.admin.updateUserById(
          targetUserId,
          { ban_duration: '0' } // Remove ban
        );
        if (error) throw error;
        result = { success: true, message: 'User enabled' };
        auditDetails.enabled = true;
        break;
      }
      case 'reset_password': {
        auditAction = 'reset_password';
        // Generate reset link
        const { data: resetData, error } = await adminClient.auth.admin.generateLink({
          type: 'recovery',
          email: email || '',
        });
        if (error) throw error;
        result = { 
          success: true, 
          message: 'Password reset link generated',
          resetLink: resetData.properties?.action_link,
        };
        auditDetails.resetLinkGenerated = true;
        break;
      }
      case 'delete': {
        auditAction = 'delete_user';
        // HARD delete: remove auth.users record (and any public.* rows with FK cascade)
        const { error: deleteError } = await adminClient.auth.admin.deleteUser(targetUserId);
        if (deleteError) throw deleteError;

        result = { success: true, message: 'User deleted (permanent)' };
        auditDetails.hardDeleted = true;
        break;
      }
      default:
        return new Response(JSON.stringify({ error: 'Invalid action' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
    }

    // Log to admin_audit_log
    await adminClient
      .from('admin_audit_log')
      .insert({
        actor_user_id: caller.id,
        actor_email: actorEmail,
        target_user_id: targetUserId,
        target_email: targetEmail,
        scope: 'user',
        action: auditAction,
        details: auditDetails,
        ts: new Date().toISOString(),
      });

    return new Response(
      JSON.stringify(result),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (e) {
    return new Response(
      JSON.stringify({ error: e?.message || String(e) }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});
