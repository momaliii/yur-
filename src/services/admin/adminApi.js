import { supabase } from '../supabase/client';

/**
 * Admin API wrapper for consistent Edge Function calls
 * Handles token refresh, error normalization, and abort support
 */

/**
 * Get admin token with automatic refresh if needed
 */
export async function getAdminToken() {
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  if (!sessionData?.session) throw new Error('Not signed in');
  
  // Check if token is expired or about to expire (within 60 seconds)
  const expiresAt = sessionData.session.expires_at;
  const now = Math.floor(Date.now() / 1000);
  const expiresIn = expiresAt ? expiresAt - now : 0;
  
  // If token is expired or expires within 60 seconds, refresh it
  if (expiresIn < 60) {
    const { data: refreshData, error: refreshError } = await supabase.auth.refreshSession();
    if (refreshError) throw refreshError;
    if (!refreshData?.session) throw new Error('Failed to refresh session');
    return refreshData.session.access_token;
  }
  
  return sessionData.session.access_token;
}

/**
 * Call an admin Edge Function with consistent error handling
 * @param {string} name - Function name (e.g., 'admin-users')
 * @param {Object} options - Request options
 * @param {string} options.method - HTTP method (default: 'GET')
 * @param {Object} options.body - Request body (for POST/PUT)
 * @param {Object} options.query - Query parameters
 * @param {Object} options.headers - Custom headers to include
 * @param {AbortSignal} options.signal - Abort signal for cancellation
 */
export async function callAdminFunction(name, options = {}) {
  const { method = 'GET', body = null, query = {}, headers = {}, signal } = options;

  try {
    const url = new URL(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/${name}`);
    Object.entries(query).forEach(([key, value]) => {
      if (value != null) {
        url.searchParams.set(key, String(value));
      }
    });

    const doFetch = async (token) => {
      const res = await fetch(url.toString(), {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
          'Content-Type': 'application/json',
          ...headers,
        },
        body: body ? JSON.stringify(body) : undefined,
        signal,
      });

      const text = await res.text();
      let json = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch {
        json = { error: text || 'Unknown error' };
      }

      return { res, json };
    };

    // First attempt
    const token1 = await getAdminToken();
    let { res, json } = await doFetch(token1);

    // If JWT is invalid, refresh session and retry once.
    if (!res.ok && res.status === 401) {
      const message = json?.error || json?.message || 'Invalid JWT';
      if (String(message).toLowerCase().includes('invalid jwt')) {
        const { data: refreshData, error: refreshError } = await supabase.auth.refreshSession();
        if (!refreshError && refreshData?.session?.access_token) {
          ({ res, json } = await doFetch(refreshData.session.access_token));
        }
      }
    }

    if (!res.ok) {
      if (res.status === 401) {
        const message = json?.error || json?.message || 'Invalid JWT';
        throw new Error(message);
      }
      if (res.status === 403) {
        throw new Error('Forbidden: Admin access required');
      }
      const message = json?.error || json?.message || `Edge Function error (${res.status})`;
      throw new Error(message);
    }

    return json;
  } catch (error) {
    // Let callers decide how to handle aborts (don’t surface as a user-facing error by default)
    if (error?.name === 'AbortError') throw error;
    throw error;
  }
}

/**
 * Cancel any pending admin API requests
 */
export function cancelAdminRequests() {
  // No-op: requests are not globally cancelled anymore.
}
