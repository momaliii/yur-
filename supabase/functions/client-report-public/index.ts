// Supabase Edge Function: client-report-public
// Returns report data for a share token (public access, no auth required)
//
// Required secrets:
// - SUPABASE_URL
// - SUPABASE_SERVICE_ROLE_KEY
//
// Deploy:
// supabase functions deploy client-report-public

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { crypto } from 'https://deno.land/std@0.192.0/crypto/mod.ts';
import { aggregateMetrics, convertCurrency } from '../_shared/customMetrics.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Hash token for comparison (SHA-256)
async function hashToken(token: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(token);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const adminClient = createClient(supabaseUrl, serviceKey);

    const url = new URL(req.url);
    const token = url.searchParams.get('token');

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
      .from('client_report_shares')
      .select('*, client_reports!inner(*)')
      .eq('tokenHash', tokenHash)
      .is('revokedAt', null)
      .maybeSingle();

    if (shareError || !share) {
      return new Response(JSON.stringify({ error: 'Invalid or expired token' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Check expiration
    if (share.expiresAt && new Date(share.expiresAt) < new Date()) {
      return new Response(JSON.stringify({ error: 'Token expired' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const report = share.client_reports;

    // Increment view count
    await adminClient
      .from('client_report_shares')
      .update({ viewCount: (share.viewCount || 0) + 1, lastViewedAt: new Date().toISOString() })
      .eq('id', share.id);

    // Get contract info
    const { data: contracts } = await adminClient
      .from('client_contracts')
      .select('*')
      .eq('clientId', report.clientId)
      .eq('status', 'active')
      .order('createdAt', { ascending: false })
      .limit(1);

    // Get layout
    const { data: layout } = await adminClient
      .from('client_report_layout')
      .select('layout')
      .eq('reportId', report.id)
      .maybeSingle();

    // Get metrics (aggregated for client view)
    const { data: metrics } = await adminClient
      .from('client_report_metrics')
      .select('*')
      .eq('reportId', report.id)
      .order('date', { ascending: false });

    // Get custom metric definitions (v2)
    const { data: metricDefinitions } = await adminClient
      .from('client_report_metric_definitions')
      .select('*')
      .eq('reportId', report.id);

    // Get client info (name only)
    const { data: client } = await adminClient
      .from('clients')
      .select('name, email')
      .eq('id', report.clientId)
      .single();

    // Calculate aggregates (including custom metrics)
    const totals = aggregateMetrics(metrics || [], metricDefinitions || []);

    // Calculate KPIs
    const kpis = {
      ctr: totals.impressions > 0 ? (totals.clicks / totals.impressions) * 100 : 0,
      cvr: totals.clicks > 0 ? (totals.conversions / totals.clicks) * 100 : 0,
      cpa: totals.conversions > 0 ? totals.spend / totals.conversions : 0,
      roas: totals.spend > 0 ? totals.revenue / totals.spend : 0,
    };

    // Get requested currency from query params (default to report's defaultCurrencyView)
    const requestedCurrency = url.searchParams.get('currency') || report.defaultCurrencyView || report.baseCurrency || 'USD';
    const currencyRates = report.currencyRates || {};

    // Convert totals if currency differs
    if (requestedCurrency !== report.baseCurrency && currencyRates) {
      const baseCurrency = report.baseCurrency || 'USD';
      totals.spend = convertCurrency(totals.spend, baseCurrency, requestedCurrency, currencyRates);
      totals.revenue = convertCurrency(totals.revenue, baseCurrency, requestedCurrency, currencyRates);
      if (totals.conversions > 0) {
        kpis.cpa = totals.spend / totals.conversions;
      }
    }

    // Group metrics by dimensions (v2)
    const metricsByDimension: Record<string, any[]> = {};
    for (const metric of metrics || []) {
      const key = [
        metric.dimensionService || 'all',
        metric.dimensionProduct || 'all',
        metric.dimensionOffer || 'all',
      ].join('|');
      if (!metricsByDimension[key]) {
        metricsByDimension[key] = [];
      }
      metricsByDimension[key].push(metric);
    }

    return new Response(
      JSON.stringify({
        report: {
          id: report.id,
          title: report.title,
          periodStart: report.periodStart,
          periodEnd: report.periodEnd,
          platforms: report.platforms || [],
          status: report.status,
          // v2: Localization & Currency
          defaultLocale: report.defaultLocale || 'en',
          availableLocales: report.availableLocales || ['en'],
          baseCurrency: report.baseCurrency || 'USD',
          currencyRates: currencyRates,
          defaultCurrencyView: report.defaultCurrencyView || report.baseCurrency || 'USD',
        },
        client: {
          name: client?.name || 'Unknown',
          email: client?.email || null,
        },
        contract: contracts?.[0] ? contracts[0] : null,
        layout: layout?.layout || [],
        metrics: metrics || [],
        metricsByDimension, // v2: Grouped by dimensions
        metricDefinitions: metricDefinitions || [], // v2: Custom metric definitions
        totals,
        kpis,
        currency: requestedCurrency, // Current display currency
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (e) {
    return new Response(JSON.stringify({ error: e?.message || String(e) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
