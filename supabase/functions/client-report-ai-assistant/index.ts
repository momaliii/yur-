// Supabase Edge Function: client-report-ai-assistant
// AI assistant for creating and enhancing client reports
//
// Required secrets:
// - SUPABASE_URL
// - SUPABASE_SERVICE_ROLE_KEY
// - OPENAI_API_KEY
//
// Deploy:
// supabase functions deploy client-report-ai-assistant

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { aggregateMetrics } from '../_shared/customMetrics.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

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
      max_tokens: 3000,
      response_format: { type: 'json_object' },
    }),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error?.message || 'Failed to get AI response');
  }

  const data = await response.json();
  return data.choices[0].message.content;
}

// Get user from Authorization header
async function getUserFromRequest(req: Request, adminClient: any): Promise<string | null> {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  
  const token = authHeader.replace('Bearer ', '');
  try {
    const { data: { user }, error } = await adminClient.auth.getUser(token);
    if (error || !user) return null;
    return user.id;
  } catch {
    return null;
  }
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
    const userId = await getUserFromRequest(req, adminClient);

    if (!userId) {
      return new Response(JSON.stringify({ error: 'Authentication required' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { action, reportId, prompt, context } = await req.json();

    if (!action) {
      return new Response(JSON.stringify({ error: 'Action required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // For actions that need an existing report, verify ownership
    if (reportId && ['generateLayout', 'generateSummary', 'parseData'].includes(action)) {
      const { data: report, error: reportError } = await adminClient
        .from('client_reports')
        .select('*')
        .eq('id', reportId)
        .eq('user_id', userId)
        .maybeSingle();

      if (reportError || !report) {
        return new Response(JSON.stringify({ error: 'Report not found or access denied' }), {
          status: 404,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Get report data for context
      const { data: metrics } = await adminClient
        .from('client_report_metrics')
        .select('*')
        .eq('reportId', report.id)
        .order('date', { ascending: false });

      const { data: metricDefinitions } = await adminClient
        .from('client_report_metric_definitions')
        .select('*')
        .eq('reportId', report.id);

      const { data: layout } = await adminClient
        .from('client_report_layout')
        .select('layout')
        .eq('reportId', report.id)
        .maybeSingle();

      const { data: client } = await adminClient
        .from('clients')
        .select('name')
        .eq('id', report.clientId)
        .single();

      const totals = aggregateMetrics(metrics || [], metricDefinitions || []);

      if (action === 'generateLayout') {
        const systemPrompt = `You are an expert at designing marketing report layouts. Analyze the provided metrics and suggest an optimal report layout with blocks.

Available block types:
- contract: Contract summary
- kpi: KPI cards (multiple KPIs in one block)
- kpi_metric: Single KPI metric card
- metrics_table: Data table
- chart: Line or bar chart
- compare_chart: Two-series comparison chart
- donut_chart: Pie/donut breakdown chart
- text: Text summary block

Block config structure:
- colSpan: 1-12 (12 = full width, 3 = 25%, 6 = 50%)
- widthPx: Custom pixel width (optional, overrides colSpan)
- For kpi: { kpiItems: ['totalSpend', 'totalRevenue', ...] }
- For chart: { type: 'line'|'bar', metric: 'spend'|'revenue'|... }
- For compare_chart: { seriesA: 'spend', seriesB: 'revenue', title: string }
- For donut_chart: { metric: 'spend'|'revenue', groupBy: 'platform'|'dimensionService'|..., title: string }
- For text: { title: string, body: string }

Return a JSON object with a "layout" array of block objects. Each block should have: { id: string, type: string, config: object }`;

        const userPrompt = `REPORT CONTEXT:
- Title: ${report.title}
- Period: ${report.periodStart || 'N/A'} to ${report.periodEnd || 'N/A'}
- Client: ${client?.name || 'Unknown'}
- Platforms: ${(report.platforms || []).join(', ') || 'N/A'}

METRICS SUMMARY:
- Total Spend: ${totals.spend.toFixed(2)}
- Total Impressions: ${totals.impressions.toLocaleString()}
- Total Clicks: ${totals.clicks.toLocaleString()}
- Total Conversions: ${totals.conversions.toLocaleString()}
- Total Revenue: ${totals.revenue.toFixed(2)}

KPIs:
- CTR: ${totals.impressions > 0 ? ((totals.clicks / totals.impressions) * 100).toFixed(2) : 0}%
- CVR: ${totals.clicks > 0 ? ((totals.conversions / totals.clicks) * 100).toFixed(2) : 0}%
- CPA: ${totals.conversions > 0 ? (totals.spend / totals.conversions).toFixed(2) : 0}
- ROAS: ${totals.spend > 0 ? (totals.revenue / totals.spend).toFixed(2) : 0}x

CUSTOM METRICS: ${metricDefinitions?.length > 0 ? metricDefinitions.map(d => d.metricKey).join(', ') : 'None'}

EXISTING LAYOUT: ${layout?.layout ? JSON.stringify(layout.layout) : 'None'}

${prompt ? `USER REQUEST: ${prompt}` : 'Suggest a comprehensive layout that highlights key performance metrics.'}

Generate a layout array. Include:
1. Contract summary (if contract data available)
2. Key KPIs (totalSpend, totalRevenue, profit, ROI, CTR, CVR, CPA, ROAS)
3. Performance charts (spend trend, revenue trend, comparison charts)
4. Breakdown charts (by platform, service, product, or offer if dimensions exist)
5. Metrics table
6. Text summary block

Return ONLY valid JSON: { "layout": [...] }`;

        const response = await callOpenAI(
          [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          openaiKey
        );

        const parsed = JSON.parse(response);
        return new Response(JSON.stringify(parsed), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      if (action === 'generateSummary') {
        const systemPrompt = `You are an expert marketing analyst. Generate concise, professional report summaries based on metrics data.

Return a JSON object with:
- title: A short, descriptive title (e.g., "Performance Overview" or "Key Insights")
- body: A 2-4 paragraph summary highlighting:
  * Overall performance (spend, revenue, profit)
  * Key trends and patterns
  * Top performing platforms/dimensions
  * Notable KPIs (CTR, CVR, CPA, ROAS)
  * Actionable insights or recommendations

Keep it professional, data-driven, and client-friendly.`;

        const userPrompt = `REPORT: ${report.title}
PERIOD: ${report.periodStart || 'N/A'} to ${report.periodEnd || 'N/A'}
CLIENT: ${client?.name || 'Unknown'}

METRICS:
- Spend: ${totals.spend.toFixed(2)} ${report.baseCurrency || 'USD'}
- Revenue: ${totals.revenue.toFixed(2)} ${report.baseCurrency || 'USD'}
- Profit: ${(totals.revenue - totals.spend).toFixed(2)} ${report.baseCurrency || 'USD'}
- Impressions: ${totals.impressions.toLocaleString()}
- Clicks: ${totals.clicks.toLocaleString()}
- Conversions: ${totals.conversions.toLocaleString()}

KPIs:
- CTR: ${totals.impressions > 0 ? ((totals.clicks / totals.impressions) * 100).toFixed(2) : 0}%
- CVR: ${totals.clicks > 0 ? ((totals.conversions / totals.clicks) * 100).toFixed(2) : 0}%
- CPA: ${totals.conversions > 0 ? (totals.spend / totals.conversions).toFixed(2) : 0} ${report.baseCurrency || 'USD'}
- ROAS: ${totals.spend > 0 ? (totals.revenue / totals.spend).toFixed(2) : 0}x

PLATFORMS: ${(report.platforms || []).join(', ') || 'N/A'}

${prompt ? `ADDITIONAL CONTEXT: ${prompt}` : ''}

Generate a summary. Return ONLY valid JSON: { "title": "...", "body": "..." }`;

        const response = await callOpenAI(
          [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          openaiKey
        );

        const parsed = JSON.parse(response);
        return new Response(JSON.stringify(parsed), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      if (action === 'parseData') {
        const systemPrompt = `You are a data parser. Extract structured metric data from natural language descriptions.

Return a JSON object with a "metrics" array. Each metric object should have:
- date: ISO date string (YYYY-MM-DD)
- platform: 'meta'|'google'|'tiktok'|'snapchat'|'pinterest' (default: 'meta')
- spend: number
- impressions: number (optional)
- clicks: number (optional)
- conversions: number (optional)
- revenue: number (optional)
- dimensionService: string (optional)
- dimensionProduct: string (optional)
- dimensionOffer: string (optional)
- extraMetrics: object (optional, for custom metrics like messages, leads, views, etc.)

If the user mentions multiple dates or platforms, create multiple metric objects.`;

        const userPrompt = `Parse this data entry: "${prompt || context || ''}"

Extract all metric information. If date is not specified, use today's date: ${new Date().toISOString().split('T')[0]}

Return ONLY valid JSON: { "metrics": [...] }`;

        const response = await callOpenAI(
          [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          openaiKey
        );

        const parsed = JSON.parse(response);
        return new Response(JSON.stringify(parsed), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    }

    if (action === 'createReport') {
      // Get client info if clientId provided
      let clientName = 'Unknown';
      if (context?.clientId) {
        const { data: client } = await adminClient
          .from('clients')
          .select('name')
          .eq('id', context.clientId)
          .eq('user_id', userId)
          .maybeSingle();
        if (client) clientName = client.name;
      }

      const systemPrompt = `You are an expert at creating marketing reports. Generate a complete report structure from a user's description.

Return a JSON object with:
- title: Report title
- periodStart: ISO date string (YYYY-MM-DD)
- periodEnd: ISO date string (YYYY-MM-DD)
- platforms: Array of platform names (e.g., ['meta', 'google'])
- suggestedLayout: Array of layout blocks (same format as generateLayout)

The layout should be comprehensive but not overwhelming. Include key KPIs, charts, and a summary.`;

      const userPrompt = `Create a report based on: "${prompt || ''}"

${context?.clientId ? `CLIENT: ${clientName}` : ''}
${context?.existingReports ? `SIMILAR REPORTS: ${JSON.stringify(context.existingReports)}` : ''}

Generate a complete report structure. Return ONLY valid JSON: { "title": "...", "periodStart": "...", "periodEnd": "...", "platforms": [...], "suggestedLayout": [...] }`;

      const response = await callOpenAI(
        [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        openaiKey
      );

      const parsed = JSON.parse(response);
      return new Response(JSON.stringify(parsed), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Invalid action' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: e?.message || String(e) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
