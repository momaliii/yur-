// Supabase Edge Function: admin-user-bulk-action
// Bulk user actions: enable/disable/delete multiple users (admin-only)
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
    const { action, targetUserIds } = body;

    if (!action || !Array.isArray(targetUserIds) || targetUserIds.length === 0) {
      return new Response(JSON.stringify({ error: 'Missing action or targetUserIds' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (!['enable', 'disable', 'delete'].includes(action)) {
      return new Response(JSON.stringify({ error: 'Invalid action' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const actorEmail = caller.email || null;
    const results: Array<{ userId: string; success: boolean }> = [];
    const errors: Array<{ userId: string; error: string }> = [];

    // Capture sample emails BEFORE mutations (deleteUser removes the user)
    const targetEmails: string[] = [];
    for (const userId of targetUserIds.slice(0, 5)) {
      try {
        const { data: userData } = await adminClient.auth.admin.getUserById(userId);
        if (userData?.user?.email) targetEmails.push(userData.user.email);
      } catch {
        // ignore
      }
    }

    // Process users in batches to avoid overwhelming the API
    const batchSize = 10;
    for (let i = 0; i < targetUserIds.length; i += batchSize) {
      const batch = targetUserIds.slice(i, i + batchSize);
      
      await Promise.all(batch.map(async (userId) => {
        try {
          if (action === 'disable') {
            const { error } = await adminClient.auth.admin.updateUserById(
              userId,
              { ban_duration: '876000h' } // ~100 years (effectively permanent)
            );
            if (error) throw error;
            results.push({ userId, success: true });
          } else if (action === 'delete') {
            const { error } = await adminClient.auth.admin.deleteUser(userId);
            if (error) throw error;
            results.push({ userId, success: true });
          } else if (action === 'enable') {
            const { error } = await adminClient.auth.admin.updateUserById(
              userId,
              { ban_duration: '0' } // Remove ban
            );
            if (error) throw error;
            results.push({ userId, success: true });
          }
        } catch (error) {
          errors.push({ userId, error: error?.message || String(error) });
        }
      }));
    }

    // Log bulk action to admin_audit_log
    await adminClient
      .from('admin_audit_log')
      .insert({
        actor_user_id: caller.id,
        actor_email: actorEmail,
        target_user_id: null, // Bulk action affects multiple users
        target_email: null,
        scope: 'user',
        action: `bulk_${action}`,
        details: {
          targetUserIds,
          targetCount: targetUserIds.length,
          successCount: results.length,
          errorCount: errors.length,
          sampleEmails: targetEmails,
          errors: errors.slice(0, 10), // First 10 errors
        },
        ts: new Date().toISOString(),
      });

    return new Response(
      JSON.stringify({
        success: true,
        processed: results.length,
        errorCount: errors.length,
        results,
        errors: errors.slice(0, 50), // Return first 50 errors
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
