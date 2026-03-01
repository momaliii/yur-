import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { encryptData } from '../_shared/encryption-utils.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const facebookAppId = Deno.env.get('FACEBOOK_APP_ID')!;
    const facebookAppSecret = Deno.env.get('FACEBOOK_APP_SECRET')!;

    if (!facebookAppId || !facebookAppSecret) {
      return new Response(
        JSON.stringify({ error: 'Facebook app credentials not configured' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Get authenticated user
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

    // Verify user token
    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) {
      return new Response(
        JSON.stringify({ error: 'Invalid token' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { code, state } = await req.json();

    if (!code) {
      return new Response(
        JSON.stringify({ error: 'Authorization code required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Exchange code for access token
    const tokenUrl = `https://graph.facebook.com/v18.0/oauth/access_token?` +
      `client_id=${facebookAppId}&` +
      `client_secret=${facebookAppSecret}&` +
      `redirect_uri=${encodeURIComponent(Deno.env.get('FACEBOOK_REDIRECT_URI') || 'http://localhost:5173/auth/facebook/callback')}&` +
      `code=${code}`;

    const tokenResponse = await fetch(tokenUrl);
    if (!tokenResponse.ok) {
      const error = await tokenResponse.text();
      console.error('Facebook token exchange error:', error);
      return new Response(
        JSON.stringify({ error: 'Failed to exchange code for token' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const tokenData = await tokenResponse.json();
    const accessToken = tokenData.access_token;

    if (!accessToken) {
      return new Response(
        JSON.stringify({ error: 'No access token received' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Get long-lived token (60 days)
    const longLivedUrl = `https://graph.facebook.com/v18.0/oauth/access_token?` +
      `grant_type=fb_exchange_token&` +
      `client_id=${facebookAppId}&` +
      `client_secret=${facebookAppSecret}&` +
      `fb_exchange_token=${accessToken}`;

    const longLivedResponse = await fetch(longLivedUrl);
    let longLivedToken = accessToken;
    if (longLivedResponse.ok) {
      const longLivedData = await longLivedResponse.json();
      longLivedToken = longLivedData.access_token || accessToken;
    }

    // Get user's ad accounts
    const accountsUrl = `https://graph.facebook.com/v18.0/me/adaccounts?` +
      `access_token=${longLivedToken}&` +
      `fields=id,name,account_id`;

    const accountsResponse = await fetch(accountsUrl);
    if (!accountsResponse.ok) {
      const error = await accountsResponse.text();
      console.error('Error fetching ad accounts:', error);
      return new Response(
        JSON.stringify({ error: 'Failed to fetch ad accounts' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const accountsData = await accountsResponse.json();
    const accounts = accountsData.data || [];

    // Store connection for each ad account
    const results = [];
    for (const account of accounts) {
      // Encrypt token using pgcrypto
      const encryptedToken = await encryptData(supabase, longLivedToken);

      const { data: existing } = await supabase
        .from('ads_connections')
        .select('id')
        .eq('user_id', user.id)
        .eq('platform', 'meta')
        .eq('accountId', account.account_id || account.id)
        .maybeSingle();

      if (existing) {
        // Update existing connection
        const { error } = await supabase
          .from('ads_connections')
          .update({
            accountName: account.name,
            authState: 'connected',
            accessTokenEncrypted: encryptedToken,
            refreshTokenEncrypted: encryptedToken, // Facebook uses long-lived tokens
            lastSyncAt: null,
            lastSyncError: null,
            updatedAt: new Date().toISOString(),
          })
          .eq('id', existing.id);

        if (!error) {
          results.push({ accountId: account.account_id || account.id, accountName: account.name, updated: true });
        }
      } else {
        // Create new connection
        const { data, error } = await supabase
          .from('ads_connections')
          .insert({
            user_id: user.id,
            platform: 'meta',
            accountId: account.account_id || account.id,
            accountName: account.name,
            authState: 'connected',
            accessTokenEncrypted: encryptedToken,
            refreshTokenEncrypted: encryptedToken,
            scopes: ['ads_read', 'ads_management'],
          })
          .select()
          .single();

        if (!error && data) {
          results.push({ accountId: account.account_id || account.id, accountName: account.name, created: true });
        }
      }
    }

    return new Response(
      JSON.stringify({ success: true, accounts: results }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Facebook OAuth error:', error);
    return new Response(
      JSON.stringify({ error: error.message || 'Internal server error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
