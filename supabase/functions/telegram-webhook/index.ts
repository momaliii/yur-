import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { decryptData } from '../_shared/encryption-utils.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Hash string using Web Crypto API
async function hashString(str: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(str);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

// Send message via Telegram Bot API
async function sendTelegramMessage(botToken: string, chatId: number, text: string): Promise<void> {
  const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
  await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: 'Markdown',
    }),
  });
}

async function sendTelegramMessageWithMarkup(
  botToken: string,
  chatId: number,
  text: string,
  replyMarkup: Record<string, unknown>
): Promise<void> {
  const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
  await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: 'Markdown',
      reply_markup: replyMarkup,
    }),
  });
}

async function answerCallbackQuery(botToken: string, callbackQueryId: string, text?: string): Promise<void> {
  const url = `https://api.telegram.org/bot${botToken}/answerCallbackQuery`;
  await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      callback_query_id: callbackQueryId,
      text,
      show_alert: false,
    }),
  });
}

type ParsedCommand = {
  cmd: string; // lowercase
  args: string; // raw args string (may be empty)
};

function parseCommand(text: string): ParsedCommand | null {
  const trimmed = String(text || '').trim();
  if (!trimmed.startsWith('/')) return null;

  // Telegram can send /cmd@BotUsername args... (esp. in groups)
  // Also users may paste args on next line.
  const firstLine = trimmed; // keep newlines for args extraction below
  const m = firstLine.match(/^\/([a-zA-Z0-9_]+)(?:@([a-zA-Z0-9_]+))?(?:\s+|\n|$)/);
  if (!m?.[1]) return null;

  const cmd = m[1].toLowerCase();
  const consumed = m[0].length;
  const args = firstLine.slice(consumed).trim();
  return { cmd, args };
}

const DEFAULT_CURRENCIES = ['EGP', 'USD', 'EUR', 'SAR'];
const EXPENSE_CATEGORIES = [
  'subscriptions',
  'fees',
  'tools',
  'salaries',
  'outsourcing',
  'advertising',
  'rent',
  'utilities',
  'internet',
  'transportation',
  'office',
  'travel',
  'other',
];

const INCOME_PAYMENT_METHODS: Array<{ value: string; label: string }> = [
  { value: 'bank', label: 'Bank Transfer' },
  { value: 'instapay', label: 'InstaPay' },
  { value: 'vodafone_cash', label: 'Vodafone Cash' },
  { value: 'cash', label: 'Cash' },
  { value: 'fawaterak_international', label: 'Fawaterak Intl' },
  { value: 'fawaterak_card', label: 'Fawaterak Card' },
  { value: 'other', label: 'Other' },
];

function mainMenuKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: '➕ Income', callback_data: 'm:income' },
        { text: '➖ Expense', callback_data: 'm:expense' },
      ],
      [{ text: '✅ Todo', callback_data: 'm:todo' }],
      [
        { text: '📊 Report', callback_data: 'm:report' },
        { text: 'ℹ️ Help', callback_data: 'm:help' },
      ],
    ],
  };
}

function cancelKeyboard() {
  return { inline_keyboard: [[{ text: '✖ Cancel', callback_data: 'm:cancel' }]] };
}

function currenciesKeyboard(prefix: string) {
  return {
    inline_keyboard: [
      DEFAULT_CURRENCIES.map((c) => ({ text: c, callback_data: `${prefix}${c}` })),
      [{ text: '✖ Cancel', callback_data: 'm:cancel' }],
    ],
  };
}

function clientsKeyboard(clients: Array<{ id: number; name?: string }>) {
  const rows: any[] = [];
  // 2 per row for readability
  for (let i = 0; i < clients.length; i += 2) {
    rows.push(
      clients.slice(i, i + 2).map((c) => ({
        text: (c.name || `Client ${c.id}`).slice(0, 24),
        callback_data: `inc:client:${c.id}`,
      }))
    );
  }
  rows.push([
    { text: '🔎 Search', callback_data: 'inc:client:search' },
    { text: 'No client', callback_data: 'inc:client:none' },
  ]);
  rows.push([{ text: '✖ Cancel', callback_data: 'm:cancel' }]);
  return { inline_keyboard: rows };
}

function categoriesKeyboard() {
  const rows: any[] = [];
  for (let i = 0; i < EXPENSE_CATEGORIES.length; i += 3) {
    rows.push(
      EXPENSE_CATEGORIES.slice(i, i + 3).map((c) => ({
        text: c,
        callback_data: `exp:cat:${c}`,
      }))
    );
  }
  rows.push([{ text: '✖ Cancel', callback_data: 'm:cancel' }]);
  return { inline_keyboard: rows };
}

function confirmKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: '✅ Confirm', callback_data: 'm:confirm' },
        { text: '✖ Cancel', callback_data: 'm:cancel' },
      ],
    ],
  };
}

function paymentMethodsKeyboard() {
  const rows: any[] = [];
  for (let i = 0; i < INCOME_PAYMENT_METHODS.length; i += 2) {
    rows.push(
      INCOME_PAYMENT_METHODS.slice(i, i + 2).map((m) => ({
        text: m.label,
        callback_data: `inc:pm:${m.value}`,
      }))
    );
  }
  rows.push([{ text: '✖ Cancel', callback_data: 'm:cancel' }]);
  return { inline_keyboard: rows };
}

function isExpired(ts: string | null): boolean {
  if (!ts) return true;
  return new Date(ts) < new Date();
}

async function clearPending(supabase: any, connectionId: number) {
  await supabase
    .from('telegram_connections')
    .update({ pendingFlow: null, pendingExpiresAt: null, updatedAt: new Date().toISOString() })
    .eq('id', connectionId);
}

async function fetchClientsPage(
  supabase: any,
  userId: string,
  {
    query,
    page,
    limit,
  }: {
    query?: string;
    page: number;
    limit: number;
  }
): Promise<{ clients: Array<{ id: number; name?: string }>; hasMore: boolean }> {
  const q = (query || '').trim();
  const p = Math.max(0, page || 0);
  const l = Math.max(1, Math.min(10, limit || 8));
  const from = p * l;
  const to = from + l; // inclusive range in PostgREST

  // Prefer ordering by name for “see all clients”
  const base = supabase.from('clients').select('id,name', { count: 'exact' }).eq('user_id', userId);
  const filtered = q ? base.ilike('name', `%${q}%`) : base;

  // Try name-order first
  let data: any[] = [];
  let count: number | null = null;
  try {
    const res = await filtered.order('name', { ascending: true }).range(from, to);
    data = res.data || [];
    count = res.count ?? null;
  } catch {
    const res = await filtered.range(from, to);
    data = res.data || [];
    count = res.count ?? null;
  }

  const clients = (data || []).map((c: any) => ({ id: c.id, name: c.name }));
  const hasMore = count !== null ? to + 1 < count : clients.length === l + 1;
  return { clients, hasMore };
}

function clientsKeyboardPaged({
  clients,
  page,
  hasMore,
  query,
}: {
  clients: Array<{ id: number; name?: string }>;
  page: number;
  hasMore: boolean;
  query?: string;
}) {
  const rows: any[] = [];
  for (let i = 0; i < clients.length; i += 2) {
    rows.push(
      clients.slice(i, i + 2).map((c) => ({
        text: (c.name || `Client ${c.id}`).slice(0, 24),
        callback_data: `inc:client:${c.id}`,
      }))
    );
  }

  const nav: any[] = [];
  if (page > 0) nav.push({ text: '⬅ Prev', callback_data: `inc:client:page:${page - 1}` });
  if (hasMore) nav.push({ text: 'Next ➡', callback_data: `inc:client:page:${page + 1}` });
  if (nav.length) rows.push(nav);

  rows.push([{ text: query ? `🔎 Search (${query.slice(0, 10)}…)` : '🔎 Search', callback_data: 'inc:client:search' }]);
  rows.push([{ text: 'No client', callback_data: 'inc:client:none' }]);
  rows.push([{ text: '✖ Cancel', callback_data: 'm:cancel' }]);
  return { inline_keyboard: rows };
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    // Parse URL path: /telegram-webhook/<connectionId>/<webhookSecret>
    // Supabase routes: /functions/v1/telegram-webhook/<connectionId>/<webhookSecret>
    const url = new URL(req.url);
    const pathParts = url.pathname.split('/').filter(p => p);
    
    // Find telegram-webhook in path
    const webhookIndex = pathParts.indexOf('telegram-webhook');
    if (webhookIndex === -1 || pathParts.length < webhookIndex + 3) {
      return new Response(
        JSON.stringify({ error: 'Invalid webhook URL' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const connectionId = parseInt(pathParts[webhookIndex + 1]);
    const webhookSecret = pathParts[webhookIndex + 2];

    if (isNaN(connectionId) || !webhookSecret) {
      return new Response(
        JSON.stringify({ error: 'Invalid connection ID or secret' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    // Get connection and verify secret
    const { data: connection, error: connError } = await supabase
      .from('telegram_connections')
      .select('*')
      .eq('id', connectionId)
      .eq('webhookSecret', webhookSecret)
      .eq('authState', 'connected')
      .maybeSingle();

    if (connError || !connection) {
      return new Response(
        JSON.stringify({ error: 'Connection not found or invalid' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Decrypt bot token
    const botToken = await decryptData(supabase, connection.botTokenEncrypted);

    // Parse Telegram update
    const update = await req.json();

    const messageText: string | null = update?.message?.text ?? null;
    const callbackData: string | null = update?.callback_query?.data ?? null;
    const callbackId: string | null = update?.callback_query?.id ?? null;
    const chatId: number | null =
      update?.message?.chat?.id ??
      update?.callback_query?.message?.chat?.id ??
      null;

    if (!chatId) {
      return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
    }

    const userId = connection.user_id;

    const parsed = messageText ? parseCommand(messageText) : null;

    // Handle /link command (can be used before linking)
    if (parsed?.cmd === 'link') {
      const code = (parsed.args || '').trim().toUpperCase();

      if (!code) {
        await sendTelegramMessage(botToken, chatId, '❌ Missing link code. Usage: `/link <code>`');
        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
      }
      
      if (!connection.linkCodeHash || !connection.linkCodeExpiresAt) {
        await sendTelegramMessage(botToken, chatId, '❌ No link code available. Please generate one in Settings.');
        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
      }

      // Check expiry
      if (new Date(connection.linkCodeExpiresAt) < new Date()) {
        await sendTelegramMessage(botToken, chatId, '❌ Link code has expired. Please generate a new one in Settings.');
        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
      }

      // Verify code
      const codeHash = await hashString(code);
      if (codeHash !== connection.linkCodeHash) {
        await sendTelegramMessage(botToken, chatId, '❌ Invalid link code. Please check and try again.');
        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
      }

      // Link the chat
      const { error: linkError } = await supabase
        .from('telegram_connections')
        .update({
          linkedChatId: chatId,
          linkCodeHash: null,
          linkCodeExpiresAt: null,
          lastMessageAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        })
        .eq('id', connection.id);

      if (linkError) throw linkError;

      await sendTelegramMessage(botToken, chatId, '✅ *Linked successfully!*\n\nYou can now use commands:\n/income, /expense, /todo, /report, /help');
      return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
    }

    // Handle callback queries (buttons)
    if (callbackData && callbackId) {
      await answerCallbackQuery(botToken, callbackId);

      // Require linked chat for everything except showing the menu/help message
      if (!connection.linkedChatId || connection.linkedChatId !== chatId) {
        await sendTelegramMessageWithMarkup(
          botToken,
          chatId,
          '❌ This chat is not linked.\n\nUse `/link <code>` first.\nGet your link code from Settings → Integrations.',
          mainMenuKeyboard()
        );
        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
      }

      // Cancel clears any pending flow
      if (callbackData === 'm:cancel') {
        await clearPending(supabase, connection.id);
        await sendTelegramMessageWithMarkup(botToken, chatId, '✅ Cancelled. Choose an action:', mainMenuKeyboard());
        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
      }

      // Menu/help/report shortcuts
      if (callbackData === 'm:help') {
        const helpText = `*Quick actions:*\nTap buttons below or use commands.\n\n/income, /expense, /todo, /report`;
        await sendTelegramMessageWithMarkup(botToken, chatId, helpText, mainMenuKeyboard());
        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
      }

      if (callbackData === 'm:report') {
        // Reuse existing report logic by faking a parsed command
        // (fallthrough to report section below by setting a local flag)
      }

      // Start flows
      if (callbackData === 'm:income') {
        await supabase
          .from('telegram_connections')
          .update({
            pendingFlow: { flow: 'income', step: 'amount' },
            pendingExpiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
            updatedAt: new Date().toISOString(),
          })
          .eq('id', connection.id);
        await sendTelegramMessageWithMarkup(botToken, chatId, '🟢 *Add Income*\nSend the amount (e.g. `1000`):', cancelKeyboard());
        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
      }

      if (callbackData === 'm:expense') {
        await supabase
          .from('telegram_connections')
          .update({
            pendingFlow: { flow: 'expense', step: 'amount' },
            pendingExpiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
            updatedAt: new Date().toISOString(),
          })
          .eq('id', connection.id);
        await sendTelegramMessageWithMarkup(botToken, chatId, '🔴 *Add Expense*\nSend the amount (e.g. `50`):', cancelKeyboard());
        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
      }

      if (callbackData === 'm:todo') {
        await supabase
          .from('telegram_connections')
          .update({
            pendingFlow: { flow: 'todo', step: 'title' },
            pendingExpiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
            updatedAt: new Date().toISOString(),
          })
          .eq('id', connection.id);
        await sendTelegramMessageWithMarkup(botToken, chatId, '✅ *Add Todo*\nSend the task title:', cancelKeyboard());
        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
      }

      // Choose currency for income/expense
      if (callbackData.startsWith('inc:cur:')) {
        const currency = callbackData.split(':')[2] || 'EGP';
        const pending = connection.pendingFlow || null;
        if (!pending || pending.flow !== 'income') {
          await sendTelegramMessageWithMarkup(botToken, chatId, 'No active income flow. Choose an action:', mainMenuKeyboard());
          return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
        }
        pending.currency = currency;
        pending.step = 'client';
        pending.clientPage = 0;
        pending.clientQuery = '';
        await supabase
          .from('telegram_connections')
          .update({ pendingFlow: pending, updatedAt: new Date().toISOString() })
          .eq('id', connection.id);
        const { clients, hasMore } = await fetchClientsPage(supabase, userId, { query: '', page: 0, limit: 8 });
        if (!clients.length) {
          await sendTelegramMessageWithMarkup(botToken, chatId, 'No clients found. Tap “No client” or search.', clientsKeyboardPaged({ clients: [], page: 0, hasMore: false }));
        } else {
          await sendTelegramMessageWithMarkup(
            botToken,
            chatId,
            'Choose a client (optional):',
            clientsKeyboardPaged({ clients, page: 0, hasMore, query: '' })
          );
        }
        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
      }

      if (callbackData === 'inc:client:search') {
        const pending = connection.pendingFlow || null;
        if (!pending || pending.flow !== 'income') {
          await sendTelegramMessageWithMarkup(botToken, chatId, 'No active income flow. Choose an action:', mainMenuKeyboard());
          return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
        }
        pending.step = 'client_search';
        await supabase
          .from('telegram_connections')
          .update({ pendingFlow: pending, updatedAt: new Date().toISOString() })
          .eq('id', connection.id);
        await sendTelegramMessageWithMarkup(
          botToken,
          chatId,
          'Type part of the client name to search (e.g. `Acme`):',
          cancelKeyboard()
        );
        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
      }

      if (callbackData.startsWith('inc:client:page:')) {
        const page = parseInt(callbackData.split(':')[3] || '0', 10) || 0;
        const pending = connection.pendingFlow || null;
        if (!pending || pending.flow !== 'income') {
          await sendTelegramMessageWithMarkup(botToken, chatId, 'No active income flow. Choose an action:', mainMenuKeyboard());
          return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
        }
        const query = String(pending.clientQuery || '');
        const { clients, hasMore } = await fetchClientsPage(supabase, userId, { query, page, limit: 8 });
        pending.step = 'client';
        pending.clientPage = page;
        await supabase
          .from('telegram_connections')
          .update({ pendingFlow: pending, updatedAt: new Date().toISOString() })
          .eq('id', connection.id);
        await sendTelegramMessageWithMarkup(
          botToken,
          chatId,
          query ? `Choose a client (search: *${query}*)` : 'Choose a client (optional):',
          clientsKeyboardPaged({ clients, page, hasMore, query })
        );
        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
      }

      if (callbackData.startsWith('inc:client:')) {
        const raw = callbackData.split(':')[2] || 'none';
        const pending = connection.pendingFlow || null;
        if (!pending || pending.flow !== 'income') {
          await sendTelegramMessageWithMarkup(botToken, chatId, 'No active income flow. Choose an action:', mainMenuKeyboard());
          return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
        }

        if (raw === 'none') {
          pending.clientId = null;
          pending.clientName = null;
        } else {
          const clientId = parseInt(raw, 10);
          pending.clientId = Number.isFinite(clientId) ? clientId : null;
          // Try to resolve a friendly name (optional)
          try {
            const { data } = await supabase
              .from('clients')
              .select('name')
              .eq('user_id', userId)
              .eq('id', pending.clientId)
              .maybeSingle();
            pending.clientName = data?.name || null;
          } catch {
            pending.clientName = null;
          }
        }

        pending.step = 'payment_method';
        await supabase
          .from('telegram_connections')
          .update({ pendingFlow: pending, updatedAt: new Date().toISOString() })
          .eq('id', connection.id);

        await sendTelegramMessageWithMarkup(
          botToken,
          chatId,
          'Choose payment method:',
          paymentMethodsKeyboard()
        );
        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
      }

      if (callbackData.startsWith('inc:pm:')) {
        const pm = callbackData.split(':')[2] || 'bank';
        const pending = connection.pendingFlow || null;
        if (!pending || pending.flow !== 'income') {
          await sendTelegramMessageWithMarkup(botToken, chatId, 'No active income flow. Choose an action:', mainMenuKeyboard());
          return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
        }
        pending.paymentMethod = pm;
        pending.step = 'notes';
        await supabase
          .from('telegram_connections')
          .update({ pendingFlow: pending, updatedAt: new Date().toISOString() })
          .eq('id', connection.id);

        await sendTelegramMessageWithMarkup(
          botToken,
          chatId,
          'Optional: send notes (or type `-` to skip).',
          cancelKeyboard()
        );
        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
      }

      if (callbackData.startsWith('exp:cur:')) {
        const currency = callbackData.split(':')[2] || 'EGP';
        const pending = connection.pendingFlow || null;
        if (!pending || pending.flow !== 'expense') {
          await sendTelegramMessageWithMarkup(botToken, chatId, 'No active expense flow. Choose an action:', mainMenuKeyboard());
          return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
        }
        pending.currency = currency;
        pending.step = 'category';
        await supabase
          .from('telegram_connections')
          .update({ pendingFlow: pending, updatedAt: new Date().toISOString() })
          .eq('id', connection.id);
        await sendTelegramMessageWithMarkup(botToken, chatId, 'Choose a category:', categoriesKeyboard());
        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
      }

      if (callbackData.startsWith('exp:cat:')) {
        const category = callbackData.split(':')[2] || 'other';
        const pending = connection.pendingFlow || null;
        if (!pending || pending.flow !== 'expense') {
          await sendTelegramMessageWithMarkup(botToken, chatId, 'No active expense flow. Choose an action:', mainMenuKeyboard());
          return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
        }
        pending.category = category;
        pending.step = 'description';
        await supabase
          .from('telegram_connections')
          .update({ pendingFlow: pending, updatedAt: new Date().toISOString() })
          .eq('id', connection.id);
        await sendTelegramMessageWithMarkup(botToken, chatId, 'Send a short description (e.g. `Figma subscription`):', cancelKeyboard());
        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
      }

      if (callbackData === 'm:confirm') {
        const pending = connection.pendingFlow || null;
        if (!pending) {
          await sendTelegramMessageWithMarkup(botToken, chatId, 'Nothing to confirm. Choose an action:', mainMenuKeyboard());
          return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
        }

        const today = new Date().toISOString().split('T')[0];
        if (pending.flow === 'income') {
          const { error } = await supabase.from('income').insert({
            user_id: userId,
            clientId: pending.clientId || null,
            amount: pending.amount,
            currency: pending.currency || 'EGP',
            paymentMethod: pending.paymentMethod || 'bank',
            receivedDate: today,
            notes: pending.notes || null,
            createdAt: new Date().toISOString(),
          });
          if (error) {
            console.error('Income insert error:', error);
            await sendTelegramMessageWithMarkup(botToken, chatId, '❌ Failed to save income.', mainMenuKeyboard());
          } else {
            await sendTelegramMessageWithMarkup(botToken, chatId, '✅ Income saved!', mainMenuKeyboard());
          }
          await clearPending(supabase, connection.id);
          return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
        }

        if (pending.flow === 'expense') {
          const { error } = await supabase.from('expenses').insert({
            user_id: userId,
            amount: pending.amount,
            currency: pending.currency || 'EGP',
            category: pending.category || 'other',
            description: pending.description || 'Expense',
            date: today,
            createdAt: new Date().toISOString(),
          });
          if (error) {
            console.error('Expense insert error:', error);
            await sendTelegramMessageWithMarkup(botToken, chatId, '❌ Failed to save expense.', mainMenuKeyboard());
          } else {
            await sendTelegramMessageWithMarkup(botToken, chatId, '✅ Expense saved!', mainMenuKeyboard());
          }
          await clearPending(supabase, connection.id);
          return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
        }

        if (pending.flow === 'todo') {
          // Get or create a list, then insert todo
          let { data: lists } = await supabase.from('lists').select('id').eq('user_id', userId).limit(1);
          let listId: number | null = lists?.[0]?.id ?? null;
          if (!listId) {
            const { data: newList, error: listError } = await supabase
              .from('lists')
              .insert({
                user_id: userId,
                name: 'Default',
                color: 'indigo',
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              })
              .select()
              .single();
            if (listError) {
              console.error('List create error:', listError);
              await sendTelegramMessageWithMarkup(botToken, chatId, '❌ Failed to create todo list.', mainMenuKeyboard());
              await clearPending(supabase, connection.id);
              return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
            }
            listId = newList.id;
          }

          const { error } = await supabase.from('todos').insert({
            user_id: userId,
            listId,
            title: pending.title,
            priority: 'medium',
            category: 'Other',
            completed: false,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
          if (error) {
            console.error('Todo insert error:', error);
            await sendTelegramMessageWithMarkup(botToken, chatId, '❌ Failed to save todo.', mainMenuKeyboard());
          } else {
            await sendTelegramMessageWithMarkup(botToken, chatId, '✅ Todo saved!', mainMenuKeyboard());
          }
          await clearPending(supabase, connection.id);
          return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
        }
      }

      // Fallback
      await sendTelegramMessageWithMarkup(botToken, chatId, 'Choose an action:', mainMenuKeyboard());
      return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
    }

    // All other commands require linked chat
    if (!connection.linkedChatId || connection.linkedChatId !== chatId) {
      await sendTelegramMessageWithMarkup(
        botToken,
        chatId,
        '❌ This chat is not linked. Use `/link <code>` first.\n\nGet your link code from Settings → Integrations.',
        mainMenuKeyboard()
      );
      return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
    }

    // Update last message time
    await supabase
      .from('telegram_connections')
      .update({ lastMessageAt: new Date().toISOString() })
      .eq('id', connection.id);

    // Guided flow input handling (when user sends plain messages)
    const pendingFlow = connection.pendingFlow;
    const pendingExpired = isExpired(connection.pendingExpiresAt || null);
    if (pendingFlow && !pendingExpired && messageText && !parsed) {
      const text = messageText.trim();

      if (pendingFlow.flow === 'income') {
        if (pendingFlow.step === 'amount') {
          const amount = parseFloat(text.replace(',', '.'));
          if (isNaN(amount) || amount <= 0) {
            await sendTelegramMessageWithMarkup(botToken, chatId, '❌ Please send a valid amount (e.g. `1000`).', cancelKeyboard());
            return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
          }
          pendingFlow.amount = amount;
          pendingFlow.step = 'currency';
          await supabase
            .from('telegram_connections')
            .update({ pendingFlow, updatedAt: new Date().toISOString() })
            .eq('id', connection.id);
          await sendTelegramMessageWithMarkup(botToken, chatId, 'Choose currency:', currenciesKeyboard('inc:cur:'));
          return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
        }

        if (pendingFlow.step === 'client_search') {
          const query = text;
          pendingFlow.clientQuery = query;
          pendingFlow.clientPage = 0;
          pendingFlow.step = 'client';
          await supabase
            .from('telegram_connections')
            .update({ pendingFlow, updatedAt: new Date().toISOString() })
            .eq('id', connection.id);

          const { clients, hasMore } = await fetchClientsPage(supabase, userId, { query, page: 0, limit: 8 });
          await sendTelegramMessageWithMarkup(
            botToken,
            chatId,
            clients.length ? `Choose a client (search: *${query}*)` : `No matches for *${query}*. Try another search:`,
            clientsKeyboardPaged({ clients, page: 0, hasMore, query })
          );
          return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
        }

        if (pendingFlow.step === 'notes') {
          pendingFlow.notes = text === '-' ? null : text;
          pendingFlow.step = 'confirm';
          await supabase
            .from('telegram_connections')
            .update({ pendingFlow, updatedAt: new Date().toISOString() })
            .eq('id', connection.id);
          const clientLine = pendingFlow.clientId
            ? `Client: *${pendingFlow.clientName || `#${pendingFlow.clientId}`}*`
            : 'Client: _none_';
          const pmLabel =
            INCOME_PAYMENT_METHODS.find((m) => m.value === (pendingFlow.paymentMethod || 'bank'))?.label ||
            pendingFlow.paymentMethod ||
            'bank';
          const pmLine = `Payment: *${pmLabel}*`;
          const summary = `Confirm income:\n\nAmount: *${pendingFlow.amount} ${pendingFlow.currency || 'EGP'}*\n${clientLine}\n${pmLine}\nNotes: ${pendingFlow.notes ? pendingFlow.notes : '_none_'}`;
          await sendTelegramMessageWithMarkup(botToken, chatId, summary, confirmKeyboard());
          return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
        }
      }

      if (pendingFlow.flow === 'expense') {
        if (pendingFlow.step === 'amount') {
          const amount = parseFloat(text.replace(',', '.'));
          if (isNaN(amount) || amount <= 0) {
            await sendTelegramMessageWithMarkup(botToken, chatId, '❌ Please send a valid amount (e.g. `50`).', cancelKeyboard());
            return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
          }
          pendingFlow.amount = amount;
          pendingFlow.step = 'currency';
          await supabase
            .from('telegram_connections')
            .update({ pendingFlow, updatedAt: new Date().toISOString() })
            .eq('id', connection.id);
          await sendTelegramMessageWithMarkup(botToken, chatId, 'Choose currency:', currenciesKeyboard('exp:cur:'));
          return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
        }

        if (pendingFlow.step === 'description') {
          pendingFlow.description = text;
          pendingFlow.step = 'confirm';
          await supabase
            .from('telegram_connections')
            .update({ pendingFlow, updatedAt: new Date().toISOString() })
            .eq('id', connection.id);
          const summary = `Confirm expense:\n\nAmount: *${pendingFlow.amount} ${pendingFlow.currency || 'EGP'}*\nCategory: *${pendingFlow.category || 'other'}*\nDescription: ${pendingFlow.description || '_none_'}`;
          await sendTelegramMessageWithMarkup(botToken, chatId, summary, confirmKeyboard());
          return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
        }
      }

      if (pendingFlow.flow === 'todo') {
        if (pendingFlow.step === 'title') {
          if (!text) {
            await sendTelegramMessageWithMarkup(botToken, chatId, '❌ Please send a task title.', cancelKeyboard());
            return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
          }
          pendingFlow.title = text;
          pendingFlow.step = 'confirm';
          await supabase
            .from('telegram_connections')
            .update({ pendingFlow, updatedAt: new Date().toISOString() })
            .eq('id', connection.id);
          const summary = `Confirm todo:\n\n*${pendingFlow.title}*`;
          await sendTelegramMessageWithMarkup(botToken, chatId, summary, confirmKeyboard());
          return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
        }
      }
    } else if (pendingFlow && pendingExpired) {
      await clearPending(supabase, connection.id);
    }

    // Handle commands
    if (parsed?.cmd === 'start') {
      await sendTelegramMessageWithMarkup(botToken, chatId, 'Welcome! Choose an action:', mainMenuKeyboard());
    } else if (parsed?.cmd === 'help') {
      const helpText = `*YUR Finance Bot Commands:*

/income <amount> [currency] [notes]
Add income entry
Example: \`/income 1000 EGP Payment from client\`

/expense <amount> [currency] [category] [description]
Add expense entry
Example: \`/expense 50 USD tools Figma subscription\`

/todo <title>
Add a todo task
Example: \`/todo Follow up with client\`

/report
View month-to-date summary

/link <code>
Link this chat (one-time setup)`;

      await sendTelegramMessageWithMarkup(botToken, chatId, helpText, mainMenuKeyboard());
    } else if (parsed?.cmd === 'income') {
      const parts = (parsed.args || '').trim().split(/\s+/).filter(Boolean);
      const amount = parseFloat(parts[0]);
      
      if (isNaN(amount) || amount <= 0) {
        await sendTelegramMessageWithMarkup(botToken, chatId, '❌ Invalid amount. Usage: `/income <amount> [currency] [notes]`', mainMenuKeyboard());
        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
      }

      const currency = parts[1]?.toUpperCase() || 'EGP';
      const notes = parts.slice(2).join(' ') || null;
      const today = new Date().toISOString().split('T')[0];

      const { error } = await supabase
        .from('income')
        .insert({
          user_id: userId,
          amount,
          currency,
          receivedDate: today,
          notes,
          createdAt: new Date().toISOString(),
        });

      if (error) {
        console.error('Error inserting income:', error);
        await sendTelegramMessageWithMarkup(botToken, chatId, '❌ Failed to save income. Please try again.', mainMenuKeyboard());
      } else {
        await sendTelegramMessageWithMarkup(botToken, chatId, `✅ Income added: ${amount} ${currency}`, mainMenuKeyboard());
      }
    } else if (parsed?.cmd === 'expense') {
      const parts = (parsed.args || '').trim().split(/\s+/).filter(Boolean);
      const amount = parseFloat(parts[0]);
      
      if (isNaN(amount) || amount <= 0) {
        await sendTelegramMessageWithMarkup(botToken, chatId, '❌ Invalid amount. Usage: `/expense <amount> [currency] [category] [description]`', mainMenuKeyboard());
        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
      }

      const currency = parts[1]?.toUpperCase() || 'EGP';
      const category = parts[2] || 'other';
      const description = parts.slice(3).join(' ') || 'Expense';
      const today = new Date().toISOString().split('T')[0];

      const { error } = await supabase
        .from('expenses')
        .insert({
          user_id: userId,
          amount,
          currency,
          category,
          description,
          date: today,
          createdAt: new Date().toISOString(),
        });

      if (error) {
        console.error('Error inserting expense:', error);
        await sendTelegramMessageWithMarkup(botToken, chatId, '❌ Failed to save expense. Please try again.', mainMenuKeyboard());
      } else {
        await sendTelegramMessageWithMarkup(botToken, chatId, `✅ Expense added: ${amount} ${currency} (${category})`, mainMenuKeyboard());
      }
    } else if (parsed?.cmd === 'todo') {
      const title = (parsed.args || '').trim();
      
      if (!title) {
        await sendTelegramMessageWithMarkup(botToken, chatId, '❌ Please provide a task title. Usage: `/todo <title>`', mainMenuKeyboard());
        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
      }

      // Get or create default list
      let { data: lists } = await supabase
        .from('lists')
        .select('id')
        .eq('user_id', userId)
        .limit(1);

      let listId: number | null = null;
      if (lists && lists.length > 0) {
        listId = lists[0].id;
      } else {
        // Create default list
        const { data: newList, error: listError } = await supabase
          .from('lists')
          .insert({
            user_id: userId,
            name: 'Default',
            color: 'indigo',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          })
          .select()
          .single();

        if (listError) {
          console.error('Error creating list:', listError);
          await sendTelegramMessageWithMarkup(botToken, chatId, '❌ Failed to create todo list. Please try again.', mainMenuKeyboard());
          return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
        }
        listId = newList.id;
      }

      const { error } = await supabase
        .from('todos')
        .insert({
          user_id: userId,
          listId,
          title,
          priority: 'medium',
          category: 'Other',
          completed: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });

      if (error) {
        console.error('Error inserting todo:', error);
        await sendTelegramMessageWithMarkup(botToken, chatId, '❌ Failed to save todo. Please try again.', mainMenuKeyboard());
      } else {
        await sendTelegramMessageWithMarkup(botToken, chatId, `✅ Todo added: ${title}`, mainMenuKeyboard());
      }
    } else if (parsed?.cmd === 'report') {
      const now = new Date();
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
      const today = now.toISOString().split('T')[0];

      // Get income
      const { data: income } = await supabase
        .from('income')
        .select('amount, currency')
        .eq('user_id', userId)
        .gte('receivedDate', startOfMonth)
        .lte('receivedDate', today);

      // Get expenses
      const { data: expenses } = await supabase
        .from('expenses')
        .select('amount, currency')
        .eq('user_id', userId)
        .gte('date', startOfMonth)
        .lte('date', today);

      // Get todos
      const { data: todos } = await supabase
        .from('todos')
        .select('completed, dueDate')
        .eq('user_id', userId);

      // Calculate totals (simplified - assumes same currency for now)
      const totalIncome = income?.reduce((sum, i) => sum + (i.amount || 0), 0) || 0;
      const totalExpenses = expenses?.reduce((sum, e) => sum + (e.amount || 0), 0) || 0;
      const net = totalIncome - totalExpenses;
      const pendingTodos = todos?.filter(t => !t.completed).length || 0;
      const completedTodos = todos?.filter(t => t.completed).length || 0;

      const reportText = `*📊 Month-to-Date Report*

*Income:* ${totalIncome.toFixed(2)} EGP
*Expenses:* ${totalExpenses.toFixed(2)} EGP
*Net:* ${net.toFixed(2)} EGP

*Todos:*
✅ Completed: ${completedTodos}
⏳ Pending: ${pendingTodos}`;

      await sendTelegramMessageWithMarkup(botToken, chatId, reportText, mainMenuKeyboard());
    } else {
      await sendTelegramMessageWithMarkup(
        botToken,
        chatId,
        'Tap buttons below to add entries quickly, or use `/help`.\n\nChoose an action:',
        mainMenuKeyboard()
      );
    }

    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders });
  } catch (error) {
    console.error('Telegram webhook error:', error);
    return new Response(
      JSON.stringify({ error: error.message || 'Internal server error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
