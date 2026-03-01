import { supabase } from '../supabase/client';

/**
 * Telegram Bot Integration Service
 * Handles bot connection and management
 */

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

function unwrapInvoke(result, defaultMsg) {
  // supabase.functions.invoke returns { data, error }
  if (result?.error) {
    const msg =
      result.error?.message ||
      result.error?.context?.error ||
      defaultMsg ||
      'Request failed';
    throw new Error(msg);
  }
  return result?.data;
}

async function requireAccessToken() {
  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  if (!session?.access_token) throw new Error('Not authenticated');
  return session.access_token;
}

async function fetchFunction(path, { method = 'POST', body } = {}) {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new Error('Missing Supabase env vars (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY)');
  }
  const accessToken = await requireAccessToken();
  const res = await fetch(`${SUPABASE_URL}/functions/v1/${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${accessToken}`,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (!res.ok) {
    // Supabase edge often returns JSON error bodies like { code, message }
    let payload = null;
    try {
      payload = await res.json();
    } catch {
      // ignore
    }
    const msg = payload?.error || payload?.message || `Edge Function returned ${res.status}`;
    throw new Error(msg);
  }

  return await res.json();
}

/**
 * Connect a Telegram bot by token
 */
export async function connectTelegramBot(botToken) {
  try {
    // Shared-bot mode: no per-user bot tokens. Keep this for backward compatibility.
    // Prefer generating a link code instead.
    throw new Error('Shared bot enabled. Use link code instead of connecting a bot token.');
  } catch (error) {
    console.error('Telegram connect error:', error);
    throw error;
  }
}

/**
 * Get connected Telegram bot for the current user
 */
export async function getTelegramConnection() {
  try {
    const { data, error } = await supabase
      .from('telegram_connections')
      .select('*')
      .maybeSingle();

    if (error) throw error;
    return data;
  } catch (error) {
    console.error('Error fetching Telegram connection:', error);
    throw error;
  }
}

/**
 * Regenerate link code for Telegram bot
 */
export async function regenerateLinkCode() {
  try {
    return await fetchFunction('telegram-link-code', { body: {} });
  } catch (error) {
    console.error('Telegram link code error:', error);
    throw error;
  }
}

/**
 * Disconnect Telegram bot
 */
export async function disconnectTelegramBot() {
  try {
    return await fetchFunction('telegram-disconnect', { body: {} });
  } catch (error) {
    console.error('Telegram disconnect error:', error);
    throw error;
  }
}

export default {
  connectTelegramBot,
  getTelegramConnection,
  regenerateLinkCode,
  disconnectTelegramBot,
};
