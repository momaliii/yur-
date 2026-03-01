import { supabase } from '../supabase/client';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;

/**
 * Facebook (Meta) Marketing API Service
 * Handles OAuth flow and data fetching from Facebook Ads
 */

// Facebook OAuth configuration
const FACEBOOK_APP_ID = import.meta.env.VITE_FACEBOOK_APP_ID || '';
const FACEBOOK_REDIRECT_URI = `${window.location.origin}/auth/facebook/callback`;

/**
 * Get Facebook OAuth URL
 */
export function getFacebookAuthUrl() {
  const scopes = [
    'ads_read',
    'ads_management',
    'business_management',
  ].join(',');
  
  const params = new URLSearchParams({
    client_id: FACEBOOK_APP_ID,
    redirect_uri: FACEBOOK_REDIRECT_URI,
    scope: scopes,
    response_type: 'code',
    state: generateState(), // CSRF protection
  });

  return `https://www.facebook.com/v18.0/dialog/oauth?${params.toString()}`;
}

/**
 * Generate random state for OAuth
 */
function generateState() {
  return Math.random().toString(36).substring(2, 15) + 
         Math.random().toString(36).substring(2, 15);
}

/**
 * Complete OAuth flow by exchanging code for token
 * This should be called from the OAuth callback page
 */
export async function completeFacebookAuth(code, state) {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) {
      throw new Error('Not authenticated');
    }

    const response = await fetch(`${SUPABASE_URL}/functions/v1/facebook-oauth`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ code, state }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to complete Facebook authentication');
    }

    return await response.json();
  } catch (error) {
    console.error('Facebook auth error:', error);
    throw error;
  }
}

/**
 * Get connected Facebook accounts for the current user
 */
export async function getFacebookConnections(clientId = null) {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) {
      throw new Error('Not authenticated');
    }

    const { data, error } = await supabase
      .from('ads_connections')
      .select('*')
      .eq('platform', 'meta')
      .eq('authState', 'connected')
      .order('createdAt', { ascending: false });

    if (error) throw error;

    // Filter by clientId if provided
    if (clientId) {
      return data.filter(conn => conn.clientId === clientId || !conn.clientId);
    }

    return data || [];
  } catch (error) {
    console.error('Error fetching Facebook connections:', error);
    throw error;
  }
}

/**
 * Disconnect a Facebook account
 */
export async function disconnectFacebook(connectionId) {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) {
      throw new Error('Not authenticated');
    }

    const { error } = await supabase
      .from('ads_connections')
      .update({ 
        authState: 'disconnected',
        accessTokenEncrypted: null,
        refreshTokenEncrypted: null,
        updatedAt: new Date().toISOString(),
      })
      .eq('id', connectionId);

    if (error) throw error;
    return true;
  } catch (error) {
    console.error('Error disconnecting Facebook:', error);
    throw error;
  }
}

/**
 * Sync data from Facebook Ads API for a specific report
 */
export async function syncFacebookData(reportId, connectionId, dateRange = null) {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) {
      throw new Error('Not authenticated');
    }

    // Default to last 30 days if no date range provided
    const endDate = dateRange?.endDate || new Date().toISOString().split('T')[0];
    const startDate = dateRange?.startDate || 
      new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    const response = await fetch(`${SUPABASE_URL}/functions/v1/facebook-sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        reportId,
        connectionId,
        startDate,
        endDate,
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to sync Facebook data');
    }

    const result = await response.json();
    return result;
  } catch (error) {
    console.error('Error syncing Facebook data:', error);
    throw error;
  }
}

/**
 * Get available ad accounts for a connected Facebook account
 */
export async function getFacebookAdAccounts(connectionId) {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) {
      throw new Error('Not authenticated');
    }

    const response = await fetch(`${SUPABASE_URL}/functions/v1/facebook-accounts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ connectionId }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to fetch ad accounts');
    }

    return await response.json();
  } catch (error) {
    console.error('Error fetching ad accounts:', error);
    throw error;
  }
}

export default {
  getFacebookAuthUrl,
  completeFacebookAuth,
  getFacebookConnections,
  disconnectFacebook,
  syncFacebookData,
  getFacebookAdAccounts,
};
