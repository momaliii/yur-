import { supabase } from '../supabase/client';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;

async function getAuthHeader() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) {
    throw new Error('Not authenticated');
  }
  return `Bearer ${session.access_token}`;
}

export const reportService = {
  async getPublicReport(token, currency = null) {
    const url = new URL(`${SUPABASE_URL}/functions/v1/client-report-public`);
    url.searchParams.set('token', token);
    if (currency) {
      url.searchParams.set('currency', currency);
    }
    
    const response = await fetch(url.toString(), {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to load report');
    }

    return await response.json();
  },

  async chat(token, question, context = null, locale = null, currency = null) {
    const response = await fetch(`${SUPABASE_URL}/functions/v1/client-report-chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ token, question, context, locale, currency }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to get AI response');
    }

    return await response.json();
  },

  async aiAssistant(action, reportId, prompt, context = null) {
    const authHeader = await getAuthHeader();
    const response = await fetch(`${SUPABASE_URL}/functions/v1/client-report-ai-assistant`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': authHeader,
      },
      body: JSON.stringify({ action, reportId, prompt, context }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to get AI response');
    }

    return await response.json();
  },
};

export default reportService;
