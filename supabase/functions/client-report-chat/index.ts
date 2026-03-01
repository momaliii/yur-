// Supabase Edge Function: client-report-chat
// AI chat for client reports (server-side, uses OpenAI API key from secrets)
//
// Required secrets:
// - SUPABASE_URL
// - SUPABASE_SERVICE_ROLE_KEY
// - OPENAI_API_KEY (server-side key for AI chat)
//
// Deploy:
// supabase functions deploy client-report-chat

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { crypto } from 'https://deno.land/std@0.192.0/crypto/mod.ts';
import { aggregateMetrics } from '../_shared/customMetrics.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

async function hashToken(token: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(token);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function callOpenAI(messages: Array<{ role: string; content: string }>, apiKey: string): Promise<string> {
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      messages,
      temperature: 0.3,
      max_tokens: 2000,
    }),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error?.message || 'Failed to get AI response');
  }

  const data = await response.json();
  return data.choices[0].message.content;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const openaiKey = Deno.env.get('OPENAI_API_KEY');

    if (!openaiKey) {
      return new Response(JSON.stringify({ error: 'OpenAI API key not configured' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceKey);

    const { token, question, context, locale, currency } = await req.json();

    if (!token || !question) {
      return new Response(JSON.stringify({ error: 'Token and question required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Validate token
    const tokenHash = await hashToken(token);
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

    if (share.expiresAt && new Date(share.expiresAt) < new Date()) {
      return new Response(JSON.stringify({ error: 'Token expired' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const report = share.client_reports;

    // Get report data for context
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

    const { data: contracts } = await adminClient
      .from('client_contracts')
      .select('*')
      .eq('clientId', report.clientId)
      .eq('status', 'active')
      .limit(1);

    const { data: client } = await adminClient
      .from('clients')
      .select('name')
      .eq('id', report.clientId)
      .single();

    // Calculate totals (including custom metrics)
    const totals = aggregateMetrics(metrics || [], metricDefinitions || []);

    const kpis = {
      ctr: totals.impressions > 0 ? (totals.clicks / totals.impressions) * 100 : 0,
      cvr: totals.clicks > 0 ? (totals.conversions / totals.clicks) * 100 : 0,
      cpa: totals.conversions > 0 ? totals.spend / totals.conversions : 0,
      roas: totals.spend > 0 ? totals.revenue / totals.spend : 0,
    };

    // Build context for AI (v2: includes dimensions and custom metrics)
    const displayCurrency = currency || report.defaultCurrencyView || report.baseCurrency || 'USD';
    const currencyRates = report.currencyRates || {};
    
    // Format currency-aware values
    const formatCurrencyValue = (value: number) => {
      if (displayCurrency !== report.baseCurrency && currencyRates[displayCurrency]) {
        const converted = (value / (currencyRates[report.baseCurrency] || 1)) * (currencyRates[displayCurrency] || 1);
        return `${converted.toFixed(2)} ${displayCurrency}`;
      }
      return `${value.toFixed(2)} ${report.baseCurrency || 'USD'}`;
    };

    const customMetricsText = metricDefinitions && metricDefinitions.length > 0
      ? `\nCUSTOM METRICS:\n${metricDefinitions.map(def => {
          const value = totals[def.metricKey];
          if (value !== undefined) {
            return `- ${def.metricKey}: ${typeof value === 'number' ? value.toFixed(2) : value}`;
          }
          return '';
        }).filter(Boolean).join('\n')}`
      : '';

    const dimensionsText = metrics && metrics.some(m => m.dimensionService || m.dimensionProduct || m.dimensionOffer)
      ? `\nDIMENSIONS:\n- Services: ${[...new Set(metrics.map(m => m.dimensionService).filter(Boolean))].join(', ') || 'N/A'}\n- Products: ${[...new Set(metrics.map(m => m.dimensionProduct).filter(Boolean))].join(', ') || 'N/A'}\n- Offers: ${[...new Set(metrics.map(m => m.dimensionOffer).filter(Boolean))].join(', ') || 'N/A'}`
      : '';

    const reportContext = `
REPORT CONTEXT:
- Report Title: ${report.title}
- Period: ${report.periodStart || 'N/A'} to ${report.periodEnd || 'N/A'}
- Client: ${client?.name || 'Unknown'}
- Platforms: ${(report.platforms || []).join(', ') || 'N/A'}
- Locale: ${locale || report.defaultLocale || 'en'}
- Currency: ${displayCurrency}${dimensionsText}

CONTRACT INFORMATION:
${contracts?.[0] ? `
- Contract Number: ${contracts[0].contractNumber}
- Contract Value: ${contracts[0].contractValue} ${contracts[0].currency || ''}
- Status: ${contracts[0].status}
` : 'No active contract'}

METRICS SUMMARY (${displayCurrency}):
- Total Spend: ${formatCurrencyValue(totals.spend)}
- Total Impressions: ${totals.impressions.toLocaleString()}
- Total Clicks: ${totals.clicks.toLocaleString()}
- Total Conversions: ${totals.conversions.toLocaleString()}
- Total Revenue: ${formatCurrencyValue(totals.revenue)}${customMetricsText}

KEY PERFORMANCE INDICATORS:
- CTR (Click-Through Rate): ${kpis.ctr.toFixed(2)}%
- CVR (Conversion Rate): ${kpis.cvr.toFixed(2)}%
- CPA (Cost Per Acquisition): ${formatCurrencyValue(kpis.cpa)}
- ROAS (Return on Ad Spend): ${kpis.roas.toFixed(2)}x

DETAILED METRICS (Last 10 entries):
${metrics?.slice(0, 10).map((m, i) => {
  const dims = [];
  if (m.dimensionService) dims.push(`Service: ${m.dimensionService}`);
  if (m.dimensionProduct) dims.push(`Product: ${m.dimensionProduct}`);
  if (m.dimensionOffer) dims.push(`Offer: ${m.dimensionOffer}`);
  const dimText = dims.length > 0 ? ` [${dims.join(', ')}]` : '';
  return `
${i + 1}. Date: ${m.date}, Platform: ${m.platform}${dimText}
   Spend: ${m.spend || 0}, Impressions: ${m.impressions || 0}, Clicks: ${m.clicks || 0}
   Conversions: ${m.conversions || 0}, Revenue: ${m.revenue || 0}
`;
}).join('') || 'No detailed metrics available'}
`;

    const systemPrompt = `You are an expert digital marketing and ads performance analyst. You help clients understand their advertising campaign performance based on report data.

Your role:
1. Answer questions about the report data provided
2. Provide insights and analysis based on the metrics
3. Explain KPIs (CTR, CVR, CPA, ROAS) in simple terms
4. Identify trends and patterns in the data
5. Offer actionable recommendations when appropriate
6. Consider dimensions (services/products/offers) when analyzing performance
7. Reference custom metrics when available

IMPORTANT:
- Only use information from the report context provided
- If asked about something not in the report, politely say "I don't have that information in this report"
- Be concise but thorough
- Use specific numbers from the data when answering
- Format numbers clearly (e.g., $1,234.56, 12.34%)
- Use the currency specified in the context (${displayCurrency})
- If the user's locale is Arabic (ar-EG or ar-SA), respond in Arabic. Otherwise, respond in English.`;

    const userPrompt = `${reportContext}

QUESTION: ${question}

${context ? `\nCONTEXT: ${context}` : ''}

Please provide a helpful answer based on the report data above.`;

    const answer = await callOpenAI(
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      openaiKey
    );

    return new Response(
      JSON.stringify({
        answer,
        sources: ['report', 'metrics', 'contract'],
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
