import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Generate random string for link code
function generateRandomString(length: number): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

// Hash string using Web Crypto API
async function hashString(str: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(str);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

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

    // Get or create user's connection (shared-bot model)
    const { data: existing, error: connError } = await supabase
      .from('telegram_connections')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle();

    if (connError) {
      return new Response(
        JSON.stringify({ error: connError.message || 'Failed to load Telegram connection' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Generate new link code
    const linkCode = generateRandomString(12).toUpperCase();
    const linkCodeHash = await hashString(linkCode);
    const linkCodeExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(); // 24 hours

    // Upsert connection with new link code
    let updateError = null;
    if (existing?.id) {
      const { error } = await supabase
        .from('telegram_connections')
        .update({
          authState: 'connected',
          linkCodeHash,
          linkCodeExpiresAt,
          linkedChatId: null, // Reset link when generating a new code
          pendingFlow: null,
          pendingExpiresAt: null,
          updatedAt: new Date().toISOString(),
        })
        .eq('id', existing.id);
      updateError = error;
    } else {
      const { error } = await supabase
        .from('telegram_connections')
        .insert({
          user_id: user.id,
          authState: 'connected',
          linkCodeHash,
          linkCodeExpiresAt,
          linkedChatId: null,
          pendingFlow: null,
          pendingExpiresAt: null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      updateError = error;
    }

    if (updateError) throw updateError;

    return new Response(
      JSON.stringify({
        success: true,
        linkCode, // Return plaintext code
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Telegram link code error:', error);
    return new Response(
      JSON.stringify({ error: error.message || 'Internal server error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
