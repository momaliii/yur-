// Supabase Edge Function: send-invoice-email
// Sends invoice via email to client with secure link
//
// Required secrets:
// - SUPABASE_URL
// - SUPABASE_ANON_KEY
// - SUPABASE_SERVICE_ROLE_KEY
// - RESEND_API_KEY
// - PUBLIC_APP_URL

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { sendEmail, hashToken, generateSecureToken, isToolLocked } from '../_shared/email.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const publicAppUrl = Deno.env.get('PUBLIC_APP_URL') || 'https://yurfinance.com';

    const authHeader = req.headers.get('Authorization') || '';
    const jwt = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7) : '';
    const callerClient = createClient(supabaseUrl, anonKey);

    const { data: userData } = await callerClient.auth.getUser(jwt);
    const caller = userData?.user;
    if (!caller) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceKey);
    const body = await req.json();
    const { invoiceId, recipientEmail } = body;

    if (!invoiceId || !recipientEmail) {
      return new Response(JSON.stringify({ error: 'Missing invoiceId or recipientEmail' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Check if invoices tool is locked for this user
    if (await isToolLocked(adminClient, caller.id, 'invoices')) {
      return new Response(JSON.stringify({ error: 'Invoice feature is temporarily disabled' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Verify user owns the invoice
    const { data: invoice, error: invoiceError } = await adminClient
      .from('invoices')
      .select('*, clients!inner(*)')
      .eq('id', invoiceId)
      .eq('user_id', caller.id)
      .maybeSingle();

    if (invoiceError || !invoice) {
      return new Response(JSON.stringify({ error: 'Invoice not found or access denied' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Verify client email matches (optional security check)
    const client = invoice.clients;
    if (client && client.email && client.email.toLowerCase() !== recipientEmail.toLowerCase()) {
      return new Response(JSON.stringify({ error: 'Recipient email does not match client email' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Generate or get existing share token
    const token = generateSecureToken();
    const tokenHash = await hashToken(token);

    // Check if share already exists
    const { data: existingShare } = await adminClient
      .from('invoice_shares')
      .select('id, token_hash')
      .eq('invoice_id', invoiceId)
      .eq('recipient_email', recipientEmail.toLowerCase())
      .is('revoked_at', null)
      .maybeSingle();

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 14); // 14 days expiry

    if (existingShare) {
      // Update existing share with new token
      await adminClient
        .from('invoice_shares')
        .update({
          token_hash: tokenHash,
          expires_at: expiresAt.toISOString(),
          last_sent_at: new Date().toISOString(),
          send_count: adminClient.rpc('increment', { table: 'invoice_shares', id: existingShare.id, column: 'send_count' }) || undefined,
        })
        .eq('id', existingShare.id);
    } else {
      // Create new share
      await adminClient
        .from('invoice_shares')
        .insert({
          invoice_id: invoiceId,
          recipient_email: recipientEmail.toLowerCase(),
          token_hash: tokenHash,
          expires_at: expiresAt.toISOString(),
          last_sent_at: new Date().toISOString(),
          send_count: 1,
          created_by_user_id: caller.id,
        });
    }

    // Fetch user branding
    const { data: profile } = await adminClient
      .from('user_profiles')
      .select('invoice_brand_name, invoice_label, invoice_primary_color, invoice_accent_color, invoice_text_color, invoice_logo_path, invoice_footer_mode')
      .eq('user_id', caller.id)
      .maybeSingle();

    // Get logo URL if logo path exists
    const normalizeLogoPath = (p: string | null | undefined) =>
      p && p.startsWith('invoice-logos/') ? p.slice('invoice-logos/'.length) : p;

    let logoUrl = null;
    const logoPath = normalizeLogoPath(profile?.invoice_logo_path);
    if (logoPath) {
      const { data: urlData } = adminClient.storage
        .from('invoice-logos')
        .getPublicUrl(logoPath);
      logoUrl = urlData?.publicUrl || null;
    }

    // Build branding with defaults
    const defaultBrandName =
      (caller.user_metadata as any)?.full_name ||
      caller.email?.split('@')?.[0] ||
      'YUR Finance';
    const brandName = profile?.invoice_brand_name || defaultBrandName;
    const label = profile?.invoice_label || 'INVOICE';
    const primaryColor = profile?.invoice_primary_color || '#6366f1';
    const accentColor = profile?.invoice_accent_color || '#8b5cf6';
    const textColor = profile?.invoice_text_color || '#ffffff';
    const footerMode = profile?.invoice_footer_mode || 'powered_by';
    
    const footerText =
      footerMode === 'powered_by'
        ? `Created by ${brandName} • Powered by YUR Finance`
        : footerMode === 'created_by_user'
        ? `Created by ${brandName}`
        : 'Created by YUR Finance';

    // Build email
    const invoiceUrl = `${publicAppUrl}/invoice/${token}`;
    const invoiceNumber = invoice.invoiceNumber || `#${invoiceId}`;
    const invoiceAmount = invoice.amount || 0;
    const invoiceCurrency = invoice.currency || 'USD';
    const dueDate = invoice.dueDate ? new Date(invoice.dueDate).toLocaleDateString() : 'N/A';

    const emailHtml = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background: linear-gradient(135deg, ${primaryColor} 0%, ${accentColor} 100%); color: ${textColor}; padding: 30px; text-align: center; border-radius: 8px 8px 0 0; }
            .content { background: #f9fafb; padding: 30px; border-radius: 0 0 8px 8px; }
            .button { display: inline-block; padding: 12px 24px; background: ${primaryColor}; color: white; text-decoration: none; border-radius: 6px; margin: 20px 0; }
            .footer { text-align: center; margin-top: 20px; color: #6b7280; font-size: 12px; }
            .logo { max-height: 60px; margin-bottom: 10px; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              ${logoUrl ? `<img src="${logoUrl}" alt="${brandName}" class="logo" />` : ''}
              <h1>${brandName}</h1>
              <p>${label}</p>
            </div>
            <div class="content">
              <h2>Invoice ${invoiceNumber}</h2>
              <p>Hello,</p>
              <p>You have received an invoice from ${brandName}.</p>
              <p><strong>Amount:</strong> ${invoiceAmount.toFixed(2)} ${invoiceCurrency}</p>
              <p><strong>Due Date:</strong> ${dueDate}</p>
              <p style="text-align: center;">
                <a href="${invoiceUrl}" class="button">View Invoice</a>
              </p>
              <p style="font-size: 12px; color: #6b7280;">
                This link will expire in 14 days. If you have any questions, please contact the sender.
              </p>
            </div>
            <div class="footer">
              <p>${footerText}</p>
            </div>
          </div>
        </body>
      </html>
    `;

    // Send email
    let emailResult;
    try {
      emailResult = await sendEmail({
        to: recipientEmail,
        subject: `Invoice ${invoiceNumber} from ${brandName}`,
        html: emailHtml,
      });
    } catch (emailError: any) {
      // Log failed email
      await adminClient.from('email_log').insert({
        direction: 'user_to_client',
        to_email: recipientEmail,
        subject: `Invoice ${invoiceNumber} from ${brandName}`,
        status: 'failed',
        error: emailError.message,
        meta: { invoice_id: invoiceId, user_id: caller.id },
      });

      throw emailError;
    }

    // Log successful email
    await adminClient.from('email_log').insert({
      direction: 'user_to_client',
      to_email: recipientEmail,
      subject: `Invoice ${invoiceNumber} from ${brandName}`,
      provider_message_id: emailResult.id,
      status: 'sent',
      meta: { invoice_id: invoiceId, user_id: caller.id },
    });

    // Update invoice status to 'sent' if it's draft
    if (invoice.status === 'draft') {
      await adminClient
        .from('invoices')
        .update({ status: 'sent' })
        .eq('id', invoiceId);
    }

    return new Response(
      JSON.stringify({ success: true, message: 'Invoice email sent successfully' }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (e: any) {
    return new Response(
      JSON.stringify({ error: e?.message || String(e) }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});
