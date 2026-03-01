import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { decryptData } from '../_shared/encryption-utils.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: 'Not authenticated' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) {
      return new Response(
        JSON.stringify({ error: 'Invalid token' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { reportId, connectionId, startDate, endDate } = await req.json();

    if (!reportId || !connectionId) {
      return new Response(
        JSON.stringify({ error: 'reportId and connectionId required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Get connection
    const { data: connection, error: connError } = await supabase
      .from('ads_connections')
      .select('*')
      .eq('id', connectionId)
      .eq('user_id', user.id)
      .eq('authState', 'connected')
      .single();

    if (connError || !connection) {
      return new Response(
        JSON.stringify({ error: 'Connection not found or invalid' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Decrypt token using pgcrypto
    const accessToken = await decryptData(supabase, connection.accessTokenEncrypted);

    // Fetch data from Facebook Marketing API
    const accountId = connection.accountId;
    const metrics = [
      'spend',
      'impressions',
      'clicks',
      'actions',
      'action_values',
      'cost_per_action_type',
    ].join(',');

    const fields = [
      'campaign_id',
      'campaign_name',
      'adset_id',
      'adset_name',
      'ad_id',
      'ad_name',
      'date_start',
      'date_stop',
    ].join(',');

    const url = `https://graph.facebook.com/v18.0/${accountId}/insights?` +
      `access_token=${accessToken}&` +
      `fields=${fields},${metrics}&` +
      `time_range={"since":"${startDate}","until":"${endDate}"}&` +
      `level=ad&` +
      `time_increment=1`;

    const response = await fetch(url);
    if (!response.ok) {
      const error = await response.text();
      console.error('Facebook API error:', error);
      
      // Update connection with error
      await supabase
        .from('ads_connections')
        .update({
          lastSyncError: error.substring(0, 500),
          updatedAt: new Date().toISOString(),
        })
        .eq('id', connectionId);

      return new Response(
        JSON.stringify({ error: 'Failed to fetch data from Facebook API' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const data = await response.json();
    const insights = data.data || [];

    // Transform Facebook data to report metrics format
    const metricsToInsert = [];
    for (const insight of insights) {
      // Extract conversions (purchases, leads, etc.)
      const actions = insight.actions || [];
      const purchases = actions.find((a: any) => a.action_type === 'purchase') || { value: '0' };
      const leads = actions.find((a: any) => a.action_type === 'lead') || { value: '0' };
      const messages = actions.find((a: any) => a.action_type === 'onsite_conversion.messaging_conversation_started_7d') || { value: '0' };

      // Extract revenue
      const actionValues = insight.action_values || [];
      const revenue = actionValues.find((av: any) => av.action_type === 'purchase') || { value: '0' };

      const date = insight.date_start || insight.date_stop || new Date().toISOString().split('T')[0];

      metricsToInsert.push({
        reportId: parseInt(reportId),
        date: date,
        platform: 'meta',
        campaignName: insight.campaign_name || null,
        adsetName: insight.adset_name || null,
        adName: insight.ad_name || null,
        spend: parseFloat(insight.spend || '0'),
        impressions: parseInt(insight.impressions || '0'),
        clicks: parseInt(insight.clicks || '0'),
        conversions: parseInt(purchases.value || '0'),
        revenue: parseFloat(revenue.value || '0'),
        extraMetrics: {
          leads: parseInt(leads.value || '0'),
          messages: parseInt(messages.value || '0'),
          campaignId: insight.campaign_id,
          adsetId: insight.adset_id,
          adId: insight.ad_id,
        },
        source: 'api_meta',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }

    // Insert metrics (upsert by date + platform + campaign)
    let inserted = 0;
    let updated = 0;

    for (const metric of metricsToInsert) {
      // Check if metric exists
      const { data: existing } = await supabase
        .from('client_report_metrics')
        .select('id')
        .eq('reportId', metric.reportId)
        .eq('date', metric.date)
        .eq('platform', 'meta')
        .eq('campaignName', metric.campaignName || '')
        .maybeSingle();

      if (existing) {
        // Update existing
        const { error } = await supabase
          .from('client_report_metrics')
          .update({
            ...metric,
            updatedAt: new Date().toISOString(),
          })
          .eq('id', existing.id);

        if (!error) updated++;
      } else {
        // Insert new
        const { error } = await supabase
          .from('client_report_metrics')
          .insert(metric);

        if (!error) inserted++;
      }
    }

    // Update connection sync status
    await supabase
      .from('ads_connections')
      .update({
        lastSyncAt: new Date().toISOString(),
        lastSyncError: null,
        updatedAt: new Date().toISOString(),
      })
      .eq('id', connectionId);

    return new Response(
      JSON.stringify({
        success: true,
        inserted,
        updated,
        total: metricsToInsert.length,
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Facebook sync error:', error);
    return new Response(
      JSON.stringify({ error: error.message || 'Internal server error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
