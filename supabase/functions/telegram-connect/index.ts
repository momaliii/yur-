import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { encryptData } from '../_shared/encryption-utils.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Generate random string for secrets/codes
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

async function safeSetMyCommands(botToken: string) {
  try {
    const url = `https://api.telegram.org/bot${botToken}/setMyCommands`;
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        commands: [
          { command: 'start', description: 'Show menu' },
          { command: 'help', description: 'Help + commands' },
          { command: 'income', description: 'Add income (or use buttons)' },
          { command: 'expense', description: 'Add expense (or use buttons)' },
          { command: 'todo', description: 'Add todo (or use buttons)' },
          { command: 'report', description: 'Month-to-date report' },
          { command: 'link', description: 'Link this chat' },
        ],
      }),
    });
  } catch (e) {
    console.error('Failed to set Telegram commands:', e);
  }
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

    const { botToken } = await req.json();

    if (!botToken) {
      return new Response(
        JSON.stringify({ error: 'Bot token required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Verify bot token with Telegram
    const getMeUrl = `https://api.telegram.org/bot${botToken}/getMe`;
    const getMeResponse = await fetch(getMeUrl);
    
    if (!getMeResponse.ok) {
      const error = await getMeResponse.text();
      console.error('Telegram getMe error:', error);
      return new Response(
        JSON.stringify({ error: 'Invalid bot token' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const botInfo = await getMeResponse.json();
    if (!botInfo.ok || !botInfo.result) {
      return new Response(
        JSON.stringify({ error: 'Failed to get bot information' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { id: botId, username: botUsername, first_name: botName } = botInfo.result;

    // Encrypt token
    const encryptedToken = await encryptData(supabase, botToken);

    // Generate webhook secret if not exists
    const webhookSecret = generateRandomString(32);

    // Generate link code (plaintext for user, hash for storage)
    const linkCode = generateRandomString(12).toUpperCase();
    const linkCodeHash = await hashString(linkCode);
    const linkCodeExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(); // 24 hours

    // Build webhook URL
    const webhookUrl = `${supabaseUrl}/functions/v1/telegram-webhook`;

    // Check for existing connection
    const { data: existing } = await supabase
      .from('telegram_connections')
      .select('id')
      .eq('user_id', user.id)
      .maybeSingle();

    let connectionId: number;
    if (existing) {
      // Update existing connection
      const { data, error } = await supabase
        .from('telegram_connections')
        .update({
          authState: 'connected',
          botId,
          botUsername,
          botName,
          botTokenEncrypted: encryptedToken,
          webhookSecret,
          linkCodeHash,
          linkCodeExpiresAt,
          linkedChatId: null, // Reset link on reconnect
          lastError: null,
          updatedAt: new Date().toISOString(),
        })
        .eq('id', existing.id)
        .select()
        .single();

      if (error) throw error;
      connectionId = data.id;
    } else {
      // Create new connection
      const { data, error } = await supabase
        .from('telegram_connections')
        .insert({
          user_id: user.id,
          authState: 'connected',
          botId,
          botUsername,
          botName,
          botTokenEncrypted: encryptedToken,
          webhookSecret,
          linkCodeHash,
          linkCodeExpiresAt,
        })
        .select()
        .single();

      if (error) throw error;
      connectionId = data.id;
    }

    // Set webhook with Telegram
    const setWebhookUrl = `https://api.telegram.org/bot${botToken}/setWebhook`;
    const webhookPayload = {
      url: `${webhookUrl}/${connectionId}/${webhookSecret}`,
      secret_token: webhookSecret, // Optional: Telegram will send this header
    };

    const webhookResponse = await fetch(setWebhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(webhookPayload),
    });

    if (!webhookResponse.ok) {
      const error = await webhookResponse.text();
      console.error('Failed to set webhook:', error);
      // Don't fail the connection, but log the error
      await supabase
        .from('telegram_connections')
        .update({ lastError: `Webhook setup failed: ${error.substring(0, 200)}` })
        .eq('id', connectionId);
    }

    // Nice UX: show command list in Telegram UI
    await safeSetMyCommands(botToken);

    return new Response(
      JSON.stringify({
        success: true,
        connection: {
          id: connectionId,
          botId,
          botUsername,
          botName,
          authState: 'connected',
        },
        linkCode, // Return plaintext code (only time user sees it)
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Telegram connect error:', error);
    return new Response(
      JSON.stringify({ error: error.message || 'Internal server error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
