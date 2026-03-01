// Supabase Edge Function: admin-user-data
// Read/write user data for a given target_user_id (with pagination)
// Supports impersonation mode via X-Impersonate-User header
//
// Required secrets:
// - SUPABASE_URL
// - SUPABASE_ANON_KEY
// - SUPABASE_SERVICE_ROLE_KEY

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const ALLOWED_TABLES = [
  'clients',
  'income',
  'expenses',
  'debts',
  'goals',
  'invoices',
  'todos',
  'lists',
  'savings',
  'savingsTransactions',
  'expectedIncome',
  'openingBalances',
  'auditLog',
];

const ALLOWED_UPDATE_FIELDS: Record<string, string[]> = {
  income: ['amount', 'netAmount', 'currency', 'receivedDate', 'status', 'notes'],
  expenses: ['amount', 'currency', 'date', 'category', 'notes'],
  clients: ['name', 'email', 'status', 'rating', 'riskLevel'],
  invoices: ['status', 'amount', 'dueDate', 'notes'],
  expectedIncome: ['status', 'amount', 'expectedDate', 'probability', 'notes'],
  // Add more as needed
};

Deno.serve(async (req) => {
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-impersonation-session',
  };

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const authHeader = req.headers.get('Authorization') || '';
    const impersonationSessionId = req.headers.get('X-Impersonation-Session') || '';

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
    const { 
      action, // 'read' | 'update' | 'delete'
      table,
      targetUserId,
      filters = {},
      page = 1,
      perPage = 50,
      recordId,
      updates = {},
    } = body;

    if (!action || !table || !targetUserId) {
      return new Response(JSON.stringify({ error: 'Missing action, table, or targetUserId' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Validate impersonation session if provided
    let effectiveTargetUserId = targetUserId;
    if (impersonationSessionId) {
      const { data: session, error: sessionError } = await adminClient
        .from('admin_impersonation_sessions')
        .select('target_user_id, expires_at, revoked_at, actor_user_id')
        .eq('id', impersonationSessionId)
        .single();
      
      if (sessionError || !session) {
        return new Response(JSON.stringify({ error: 'Invalid impersonation session' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      
      // Validate session belongs to caller
      if (session.actor_user_id !== caller.id) {
        return new Response(JSON.stringify({ error: 'Impersonation session does not belong to caller' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      
      // Validate session not expired
      if (new Date(session.expires_at) < new Date()) {
        return new Response(JSON.stringify({ error: 'Impersonation session expired' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      
      // Validate session not revoked
      if (session.revoked_at) {
        return new Response(JSON.stringify({ error: 'Impersonation session revoked' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      
      // Use session's target user
      effectiveTargetUserId = session.target_user_id;
    }

    if (!ALLOWED_TABLES.includes(table)) {
      return new Response(JSON.stringify({ error: 'Table not allowed' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    let result;
    let auditAction = '';

    if (action === 'read') {
      auditAction = 'read_user_data';
      let query = adminClient
        .from(table)
        .select('*', { count: 'exact' })
        .eq('user_id', effectiveTargetUserId);

      // Apply filters
      if (filters.dateFrom) {
        const dateField = filters.dateField || 'createdAt';
        query = query.gte(dateField, filters.dateFrom);
      }
      if (filters.dateTo) {
        const dateField = filters.dateField || 'createdAt';
        query = query.lte(dateField, filters.dateTo);
      }
      if (filters.clientId) {
        query = query.eq('clientId', filters.clientId);
      }

      const from = (page - 1) * perPage;
      const to = from + perPage - 1;

      const { data, error, count } = await query.range(from, to);
      if (error) throw error;

      result = {
        success: true,
        data: data || [],
        pagination: {
          page,
          perPage,
          total: count || 0,
          totalPages: Math.ceil((count || 0) / perPage),
        },
      };
    } else if (action === 'update') {
      auditAction = 'update_user_data';
      if (!recordId) {
        return new Response(JSON.stringify({ error: 'Missing recordId for update' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const allowedFields = ALLOWED_UPDATE_FIELDS[table] || [];
      const filteredUpdates: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(updates)) {
        if (allowedFields.includes(key)) {
          filteredUpdates[key] = value;
        }
      }

      if (Object.keys(filteredUpdates).length === 0) {
        return new Response(JSON.stringify({ error: 'No allowed fields to update' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data, error } = await adminClient
        .from(table)
        .update(filteredUpdates)
        .eq('id', recordId)
        .eq('user_id', effectiveTargetUserId)
        .select()
        .single();

      if (error) throw error;

      result = {
        success: true,
        data,
        message: 'Record updated',
      };
    } else if (action === 'delete') {
      auditAction = 'delete_user_data';
      if (!recordId) {
        return new Response(JSON.stringify({ error: 'Missing recordId for delete' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { error } = await adminClient
        .from(table)
        .delete()
        .eq('id', recordId)
        .eq('user_id', effectiveTargetUserId);

      if (error) throw error;

      result = {
        success: true,
        message: 'Record deleted',
      };
    } else {
      return new Response(JSON.stringify({ error: 'Invalid action' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Get emails for audit log
    const actorEmail = caller.email || null;
    let targetEmail = null;
    if (effectiveTargetUserId) {
      const { data: targetUserData } = await adminClient.auth.admin.getUserById(effectiveTargetUserId);
      targetEmail = targetUserData?.user?.email || null;
    }

    // Log to admin_audit_log
    await adminClient
      .from('admin_audit_log')
      .insert({
        actor_user_id: caller.id,
        actor_email: actorEmail,
        target_user_id: effectiveTargetUserId,
        target_email: targetEmail,
        scope: 'data',
        action: auditAction,
        details: {
          table,
          recordId: recordId || null,
          action,
          filters: action === 'read' ? filters : null,
          updates: action === 'update' ? updates : null,
        },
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
