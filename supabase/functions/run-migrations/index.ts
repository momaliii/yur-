// Edge Function to run encryption migrations
// This function runs migrations that require the encryption key from Supabase Secrets
//
// Usage: POST /run-migrations
// Body: { "migration": "001" | "002" | "003" | "all" }
//
// Required secrets:
// - SUPABASE_URL
// - SUPABASE_SERVICE_ROLE_KEY
// - ENCRYPTION_KEY

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const encryptionKey = Deno.env.get('ENCRYPTION_KEY');

    if (!encryptionKey) {
      return new Response(
        JSON.stringify({ error: 'ENCRYPTION_KEY not set in Supabase Secrets' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    // Verify admin access (optional - you can remove this if you want)
    const authHeader = req.headers.get('Authorization');
    if (authHeader) {
      const token = authHeader.replace('Bearer ', '');
      const { data: { user }, error: authError } = await supabase.auth.getUser(token);
      if (authError || !user) {
        return new Response(
          JSON.stringify({ error: 'Invalid token' }),
          { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

    const { migration } = await req.json();

    if (!migration) {
      return new Response(
        JSON.stringify({ error: 'Migration name required (001, 002, 003, or all)' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const results: any = {};

    // Run migration 001: Encrypt existing tokens
    if (migration === '001' || migration === 'all') {
      try {
        const { data, error } = await supabase.rpc('migrate_encrypt_existing_tokens', {
          encryption_key: encryptionKey,
        });
        if (error) throw error;
        results.migration_001 = { success: true, updated: data || 0 };
      } catch (error: any) {
        results.migration_001 = { success: false, error: error.message };
      }
    }

    // Run migration 002: Encrypt personal data
    if (migration === '002' || migration === 'all') {
      try {
        const { data, error } = await supabase.rpc('migrate_encrypt_personal_data', {
          encryption_key: encryptionKey,
        });
        if (error) throw error;
        results.migration_002 = { success: true, updated: data || 0 };
      } catch (error: any) {
        results.migration_002 = { success: false, error: error.message };
      }
    }

    // Run migration 003: Encrypt financial notes
    if (migration === '003' || migration === 'all') {
      try {
        const { data, error } = await supabase.rpc('migrate_encrypt_financial_notes', {
          encryption_key: encryptionKey,
        });
        if (error) throw error;
        results.migration_003 = { success: true, updated: data || 0 };
      } catch (error: any) {
        results.migration_003 = { success: false, error: error.message };
      }
    }

    return new Response(
      JSON.stringify({ success: true, results }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error: any) {
    console.error('Migration error:', error);
    return new Response(
      JSON.stringify({ error: error.message || 'Internal server error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
