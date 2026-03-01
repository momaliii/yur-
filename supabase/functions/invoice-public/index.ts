// Supabase Edge Function: invoice-public
// Returns invoice data for a share token (public access, no auth required)
//
// Required secrets:
// - SUPABASE_URL
// - SUPABASE_SERVICE_ROLE_KEY

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { hashToken } from '../_shared/email.ts';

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
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const adminClient = createClient(supabaseUrl, serviceKey);

    const url = new URL(req.url);
    const token = url.searchParams.get('token') || url.pathname.split('/').pop();

    if (!token) {
      return new Response(JSON.stringify({ error: 'Token required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Hash the provided token
    const tokenHash = await hashToken(token);

    // Find share record
    const { data: share, error: shareError } = await adminClient
      .from('invoice_shares')
      .select('*, invoices!inner(*, clients(*))')
      .eq('token_hash', tokenHash)
      .is('revoked_at', null)
      .maybeSingle();

    if (shareError || !share) {
      return new Response(JSON.stringify({ error: 'Invalid or expired token' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Check expiration
    if (share.expires_at && new Date(share.expires_at) < new Date()) {
      return new Response(JSON.stringify({ error: 'Token expired' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const invoice = share.invoices;
    const client = invoice.clients;

    // Fetch user branding
    const normalizeLogoPath = (p: string | null | undefined) =>
      p && p.startsWith('invoice-logos/') ? p.slice('invoice-logos/'.length) : p;

    let defaultBrandName = 'YUR Finance';
    try {
      const { data: userRes, error: userErr } = await adminClient.auth.admin.getUserById(invoice.user_id);
      if (!userErr && userRes?.user) {
        defaultBrandName =
          (userRes.user.user_metadata as any)?.full_name ||
          userRes.user.email?.split('@')?.[0] ||
          defaultBrandName;
      }
    } catch {
      // ignore fallback lookup failures
    }

    const { data: profile } = await adminClient
      .from('user_profiles')
      .select('invoice_brand_name, invoice_label, invoice_primary_color, invoice_accent_color, invoice_text_color, invoice_logo_path, invoice_footer_mode')
      .eq('user_id', invoice.user_id)
      .maybeSingle();

    // Get logo URL if logo path exists
    let logoUrl = null;
    const logoPath = normalizeLogoPath(profile?.invoice_logo_path);
    if (logoPath) {
      const { data: urlData } = adminClient.storage
        .from('invoice-logos')
        .getPublicUrl(logoPath);
      logoUrl = urlData?.publicUrl || null;
    }

    // Build branding object with defaults
    const branding = {
      brandName: profile?.invoice_brand_name || defaultBrandName,
      label: profile?.invoice_label || 'INVOICE',
      primaryColor: profile?.invoice_primary_color || '#6366f1',
      accentColor: profile?.invoice_accent_color || '#8b5cf6',
      textColor: profile?.invoice_text_color || '#ffffff',
      logoUrl,
      footerMode: profile?.invoice_footer_mode || 'powered_by',
    };

    // Return invoice data (sanitized for public view)
    return new Response(
      JSON.stringify({
        invoice: {
          id: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
          issueDate: invoice.issueDate,
          dueDate: invoice.dueDate,
          amount: invoice.amount,
          currency: invoice.currency,
          status: invoice.status,
          items: invoice.items || [],
          notes: invoice.notes,
        },
        client: client ? {
          name: client.name,
          email: client.email,
        } : null,
        branding,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (e: any) {
    return new Response(
      JSON.stringify({ error: e?.message || String(e) }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});
