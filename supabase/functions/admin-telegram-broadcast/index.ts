// Supabase Edge Function: admin-telegram-broadcast
// Admin-only endpoint to broadcast a Telegram message to linked users.
//
// Notes:
// - Uses ONE shared bot token (TELEGRAM_BOT_TOKEN secret).
// - Users must have telegram_connections.authState='connected' and linkedChatId set.
//
// Required secrets:
// - SUPABASE_URL
// - SUPABASE_ANON_KEY
// - SUPABASE_SERVICE_ROLE_KEY
// - TELEGRAM_BOT_TOKEN

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { isAdmin } from '../_shared/email.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

async function sendTelegramMessage(botToken: string, chatId: number, text: string): Promise<void> {
  const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      // Keep plain text to avoid markdown parsing issues in broadcast
      disable_web_page_preview: true,
    }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Telegram sendMessage failed: ${res.status} ${errText}`);
  }
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    // Prefer DB-configured shared token (fallback to env)
    let telegramBotToken = Deno.env.get('TELEGRAM_BOT_TOKEN') || '';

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

    if (!telegramBotToken) {
      const { data: tokenRow } = await adminClient
        .from('app_settings')
        .select('valueEncrypted')
        .eq('key', 'telegram_bot_token')
        .maybeSingle();
      if (tokenRow?.valueEncrypted) {
        const { data: decrypted, error } = await adminClient.rpc('decrypt_data', {
          encrypted_data: tokenRow.valueEncrypted,
          encryption_key_param: Deno.env.get('ENCRYPTION_KEY') || '',
        });
        if (!error && decrypted) telegramBotToken = decrypted;
      }
    }

    if (!telegramBotToken) throw new Error('Shared Telegram bot token not configured');

    const body = await req.json();
    const {
      userEmails,
      planFilter,
      message,
      dryRun,
      throttleMs,
    }: {
      userEmails?: string[];
      planFilter?: 'free' | 'pro' | string;
      message?: string;
      dryRun?: boolean;
      throttleMs?: number;
    } = body || {};

    if (!message || !String(message).trim()) {
      return new Response(JSON.stringify({ error: 'Missing message' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Determine recipient user IDs (mirrors admin-send-notification)
    let recipientUserIds: string[] = [];

    if (userEmails && Array.isArray(userEmails) && userEmails.length) {
      const emails = userEmails.map((e) => String(e).toLowerCase()).filter(Boolean);
      const { data: authUsers } = await adminClient.auth.admin.listUsers();
      const idMap = new Map<string, string>();
      (authUsers?.users || []).forEach((u: any) => {
        if (u.email && emails.includes(String(u.email).toLowerCase())) {
          idMap.set(String(u.email).toLowerCase(), u.id);
        }
      });
      recipientUserIds = Array.from(idMap.values());
    } else if (planFilter) {
      const { data: subs } = await adminClient
        .from('user_subscriptions')
        .select('user_id')
        .eq('plan', planFilter)
        .eq('status', 'active');
      recipientUserIds = (subs || []).map((s: any) => s.user_id);
    } else {
      // Default: all users who linked Telegram
      recipientUserIds = [];
    }

    // Load telegram connections (either filtered or all)
    let connQuery = adminClient
      .from('telegram_connections')
      .select('id,user_id,linkedChatId,botTokenEncrypted,authState');

    if (recipientUserIds.length) {
      connQuery = connQuery.in('user_id', recipientUserIds);
    }

    const { data: conns, error: connErr } = await connQuery;
    if (connErr) throw connErr;

    const targets = (conns || []).filter((c: any) => c.authState === 'connected' && !!c.linkedChatId);

    if (!targets.length) {
      return new Response(
        JSON.stringify({
          success: true,
          message: 'No linked Telegram users found',
          targets: 0,
          sent: 0,
          failed: 0,
          dryRun: !!dryRun,
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    let sent = 0;
    let failed = 0;
    const errors: Array<{ user_id: string; error: string }> = [];

    const delay = Math.max(0, Math.min(500, throttleMs ?? 50));

    for (const t of targets) {
      try {
        if (!dryRun) {
          await sendTelegramMessage(telegramBotToken, Number(t.linkedChatId), String(message));
        }
        sent++;
      } catch (e: any) {
        failed++;
        errors.push({ user_id: t.user_id, error: e?.message || String(e) });
      }

      if (delay) await sleep(delay);
    }

    return new Response(
      JSON.stringify({
        success: true,
        targets: targets.length,
        sent,
        failed,
        dryRun: !!dryRun,
        errors: errors.slice(0, 25), // cap payload size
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

