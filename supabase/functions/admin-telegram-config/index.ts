// Supabase Edge Function: admin-telegram-config
// Admin-only endpoint to configure the shared Telegram bot token + webhook secret.
//
// Stores secrets encrypted in public.app_settings:
// - telegram_bot_token
// - telegram_webhook_secret
//
// Required secrets:
// - SUPABASE_URL
// - SUPABASE_ANON_KEY
// - SUPABASE_SERVICE_ROLE_KEY
// - ENCRYPTION_KEY

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { isAdmin } from '../_shared/email.ts';
import { encryptData, decryptData } from '../_shared/encryption-utils.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

async function telegramGetMe(botToken: string) {
  const url = `https://api.telegram.org/bot${botToken}/getMe`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Telegram getMe failed: ${res.status}`);
  const json = await res.json();
  if (!json?.ok) throw new Error('Telegram getMe returned ok=false');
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

    if (req.method === 'GET') {
      const { data: tokenRow } = await adminClient
        .from('app_settings')
        .select('valueEncrypted,updatedAt')
        .eq('key', 'telegram_bot_token')
        .maybeSingle();

      const { data: secretRow } = await adminClient
        .from('app_settings')
        .select('valueEncrypted,updatedAt')
        .eq('key', 'telegram_webhook_secret')
        .maybeSingle();

      let botInfo: any = null;
      if (tokenRow?.valueEncrypted) {
        try {
          const token = await decryptData(adminClient, tokenRow.valueEncrypted);
          botInfo = await telegramGetMe(token);
        } catch {
          botInfo = null;
        }
      }

      return new Response(
        JSON.stringify({
          configured: {
            botToken: !!tokenRow?.valueEncrypted,
            webhookSecret: !!secretRow?.valueEncrypted,
          },
          bot: botInfo
            ? { id: botInfo.id, username: botInfo.username, first_name: botInfo.first_name }
            : null,
          updatedAt: {
            botToken: tokenRow?.updatedAt || null,
            webhookSecret: secretRow?.updatedAt || null,
          },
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

    const body = await req.json();
    const botToken = String(body?.botToken || '').trim();
    const webhookSecret = String(body?.webhookSecret || '').trim();

    if (!botToken) {
      return new Response(JSON.stringify({ error: 'Missing botToken' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Validate token with Telegram
    const botInfo = await telegramGetMe(botToken);

    const tokenEnc = await encryptData(adminClient, botToken);
    const secretEnc = webhookSecret ? await encryptData(adminClient, webhookSecret) : null;

    const now = new Date().toISOString();

    await adminClient.from('app_settings').upsert(
      {
        key: 'telegram_bot_token',
        valueEncrypted: tokenEnc,
        updatedAt: now,
        updatedBy: caller.id,
      },
      { onConflict: 'key' }
    );

    if (secretEnc) {
      await adminClient.from('app_settings').upsert(
        {
          key: 'telegram_webhook_secret',
          valueEncrypted: secretEnc,
          updatedAt: now,
          updatedBy: caller.id,
        },
        { onConflict: 'key' }
      );
    }

    return new Response(
      JSON.stringify({
        success: true,
        bot: { id: botInfo.id, username: botInfo.username, first_name: botInfo.first_name },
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

