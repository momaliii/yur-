// Shared email utilities for Resend
// Used by all Edge Functions that send emails

interface EmailOptions {
  to: string;
  subject: string;
  html: string;
  from?: string;
}

export async function sendEmail(options: EmailOptions): Promise<{ id: string }> {
  const resendApiKey = Deno.env.get('RESEND_API_KEY');
  if (!resendApiKey) {
    throw new Error('RESEND_API_KEY not configured');
  }

  const fromEmail = options.from || Deno.env.get('RESEND_FROM_EMAIL') || 'noreply@yurfinance.com';
  const fromLabel = Deno.env.get('RESEND_FROM_LABEL') || 'YUR Finance';

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: `${fromLabel} <${fromEmail}>`,
      to: options.to,
      subject: options.subject,
      html: options.html,
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Resend API error: ${error}`);
  }

  const data = await response.json();
  return { id: data.id };
}

// Hash token for storage (SHA-256)
export async function hashToken(token: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(token);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Generate secure random token
export function generateSecureToken(): string {
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  return Array.from(array, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

// Check if user has admin access
export async function isAdmin(
  supabaseClient: any,
  userId: string
): Promise<boolean> {
  const { data } = await supabaseClient
    .from('admin_users')
    .select('user_id')
    .eq('user_id', userId)
    .maybeSingle();
  return !!data;
}

// Check if tool is locked for user
export async function isToolLocked(
  supabaseClient: any,
  userId: string,
  toolKey: string
): Promise<boolean> {
  const { data } = await supabaseClient
    .from('tool_locks')
    .select('locked_until')
    .eq('user_id', userId)
    .eq('tool_key', toolKey)
    .gt('locked_until', new Date().toISOString())
    .maybeSingle();
  return !!data;
}
