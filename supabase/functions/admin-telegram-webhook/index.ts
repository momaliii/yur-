// Supabase Edge Function: admin-telegram-webhook
// Admin-only: set/check Telegram webhook for the shared bot.
//
// Reads token/secret from public.app_settings:
// - telegram_bot_token
// - telegram_webhook_secret (optional)
//
// Required secrets:
// - SUPABASE_URL
// - SUPABASE_ANON_KEY
// - SUPABASE_SERVICE_ROLE_KEY
// - ENCRYPTION_KEY

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { isAdmin } from '../_shared/email.ts';
import { decryptData } from '../_shared/encryption-utils.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

async function telegramGetWebhookInfo(botToken: string) {
  const url = `https://api.telegram.org/bot${botToken}/getWebhookInfo`;
  const res = await fetch(url);
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.ok) {
    throw new Error(`Telegram getWebhookInfo failed (${res.status})`);
  }
  return json.result;
}

async function telegramSetWebhook(botToken: string, webhookUrl: string, secretToken?: string) {
  const url = `https://api.telegram.org/bot${botToken}/setWebhook`;
  const payload: any = { url: webhookUrl };
  if (secretToken) payload.secret_token = secretToken;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.ok) {
    throw new Error(`Telegram setWebhook failed (${res.status}): ${json?.description || 'unknown'}`);
  }
  return json.result;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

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
    if (!(await isAdmin(adminClient, caller.id))) {
      return new Response(JSON.stringify({ error: 'Forbidden' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: tokenRow } = await adminClient
      .from('app_settings')
      .select('valueEncrypted')
      .eq('key', 'telegram_bot_token')
      .maybeSingle();

    if (!tokenRow?.valueEncrypted) {
      return new Response(JSON.stringify({ error: 'Telegram bot token not configured' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const botToken = await decryptData(adminClient, tokenRow.valueEncrypted);

    const { data: secretRow } = await adminClient
      .from('app_settings')
      .select('valueEncrypted')
      .eq('key', 'telegram_webhook_secret')
      .maybeSingle();

    let secretToken: string | null = null;
    if (secretRow?.valueEncrypted) {
      secretToken = await decryptData(adminClient, secretRow.valueEncrypted);
    }

    const expectedWebhookUrl = `${supabaseUrl}/functions/v1/telegram-webhook-shared`;

    if (req.method === 'GET') {
      const info = await telegramGetWebhookInfo(botToken);
      return new Response(
        JSON.stringify({
          expectedWebhookUrl,
          current: info,
          matches: String(info?.url || '') === expectedWebhookUrl,
          secretConfigured: !!secretToken,
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (req.method !== 'POST') {
      return new Response(JSON.stringify({ error: 'Method not allowed' }), {
        status: 405,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const result = await telegramSetWebhook(botToken, expectedWebhookUrl, secretToken || undefined);
    const info = await telegramGetWebhookInfo(botToken);

    return new Response(
      JSON.stringify({
        success: true,
        expectedWebhookUrl,
        setWebhookResult: result,
        current: info,
        matches: String(info?.url || '') === expectedWebhookUrl,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e?.message || String(e) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

