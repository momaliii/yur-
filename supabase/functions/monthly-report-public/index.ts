// Supabase Edge Function: monthly-report-public
// Returns monthly report data for a share token (public access, no auth required)
//
// Required secrets:
// - SUPABASE_URL
// - SUPABASE_SERVICE_ROLE_KEY

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { hashToken } from '../_shared/email.ts';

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
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const adminClient = createClient(supabaseUrl, serviceKey);

    const url = new URL(req.url);
    const token = url.searchParams.get('token') || url.pathname.split('/').pop();

    if (!token) {
      return new Response(JSON.stringify({ error: 'Token required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Hash the provided token
    const tokenHash = await hashToken(token);

    // Find share record
    const { data: share, error: shareError } = await adminClient
      .from('monthly_report_shares')
      .select('*')
      .eq('token_hash', tokenHash)
      .is('revoked_at', null)
      .maybeSingle();

    if (shareError || !share) {
      return new Response(JSON.stringify({ error: 'Invalid or expired token' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Check expiration
    if (share.expires_at && new Date(share.expires_at) < new Date()) {
      return new Response(JSON.stringify({ error: 'Token expired' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { year, month, user_id } = share;

    // Calculate date range for the month
    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 0); // Last day of the month

    // Get user's financial data for this month
    const startDateStr = startDate.toISOString().split('T')[0];
    const endDateStr = endDate.toISOString().split('T')[0];

    // Get income
    const { data: income } = await adminClient
      .from('income')
      .select('*')
      .eq('user_id', user_id)
      .gte('receivedDate', startDateStr)
      .lte('receivedDate', endDateStr);

    // Get expenses
    const { data: expenses } = await adminClient
      .from('expenses')
      .select('*')
      .eq('user_id', user_id)
      .gte('date', startDateStr)
      .lte('date', endDateStr);

    // Calculate totals
    const totalIncome = (income || []).reduce((sum: number, item: any) => sum + (item.amount || 0), 0);
    const totalExpenses = (expenses || []).reduce((sum: number, item: any) => sum + (item.amount || 0), 0);
    const netProfit = totalIncome - totalExpenses;

    // Group expenses by category
    const expensesByCategory: Record<string, number> = {};
    (expenses || []).forEach((exp: any) => {
      const cat = exp.category || 'Other';
      expensesByCategory[cat] = (expensesByCategory[cat] || 0) + (exp.amount || 0);
    });

    // Get client breakdown (income by client)
    const clientBreakdown: Record<string, number> = {};
    (income || []).forEach((inc: any) => {
      if (inc.clientId) {
        const { data: client } = await adminClient
          .from('clients')
          .select('name')
          .eq('id', inc.clientId)
          .maybeSingle();
        const clientName = client?.name || 'Unknown';
        clientBreakdown[clientName] = (clientBreakdown[clientName] || 0) + (inc.amount || 0);
      }
    });

    const monthName = startDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

    return new Response(
      JSON.stringify({
        period: {
          year,
          month,
          name: monthName,
          startDate: startDateStr,
          endDate: endDateStr,
        },
        summary: {
          totalIncome,
          totalExpenses,
          netProfit,
        },
        expensesByCategory: Object.entries(expensesByCategory).map(([name, value]) => ({ name, value })),
        clientBreakdown: Object.entries(clientBreakdown).map(([name, value]) => ({ name, value })),
        transactions: {
          income: (income || []).length,
          expenses: (expenses || []).length,
        },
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
