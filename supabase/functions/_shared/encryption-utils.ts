// Encryption utilities for Supabase Edge Functions
// These functions call the SQL encryption functions via RPC
// The encryption key is read from Supabase Secrets (ENCRYPTION_KEY)

import { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';

/**
 * Get encryption key from environment variables (Supabase Secrets)
 * @returns Encryption key string
 */
function getEncryptionKey(): string {
  const key = Deno.env.get('ENCRYPTION_KEY');
  if (!key || key === '') {
    throw new Error(
      'ENCRYPTION_KEY not set. Please add ENCRYPTION_KEY to Supabase Edge Functions Secrets.'
    );
  }
  return key;
}

/**
 * Encrypt sensitive data using pgcrypto
 * @param supabase - Supabase client with service role key
 * @param data - Plain text data to encrypt
 * @returns Encrypted data as base64 string
 */
export async function encryptData(
  supabase: SupabaseClient,
  data: string
): Promise<string> {
  if (!data) {
    return '';
  }

  try {
    const encryptionKey = getEncryptionKey();
    const { data: encrypted, error } = await supabase.rpc('encrypt_data', {
      data_to_encrypt: data,
      // Must match SQL function param name in `supabase/migrations/encryption_functions.sql`
      encryption_key_param: encryptionKey,
    });

    if (error) {
      console.error('Encryption error:', error);
      throw new Error(`Failed to encrypt data: ${error.message}`);
    }

    if (!encrypted) {
      throw new Error('Encryption returned null');
    }

    return encrypted;
  } catch (error) {
    console.error('Encryption error:', error);
    throw error;
  }
}

/**
 * Decrypt sensitive data using pgcrypto
 * @param supabase - Supabase client with service role key
 * @param encryptedData - Encrypted data as base64 string
 * @returns Decrypted plain text data
 */
export async function decryptData(
  supabase: SupabaseClient,
  encryptedData: string
): Promise<string> {
  if (!encryptedData) {
    return '';
  }

  try {
    const encryptionKey = getEncryptionKey();
    const { data: decrypted, error } = await supabase.rpc('decrypt_data', {
      encrypted_data: encryptedData,
      // Must match SQL function param name in `supabase/migrations/encryption_functions.sql`
      encryption_key_param: encryptionKey,
    });

    if (error) {
      console.error('Decryption error:', error);
      throw new Error(`Failed to decrypt data: ${error.message}`);
    }

    if (!decrypted) {
      throw new Error('Decryption returned null');
    }

    return decrypted;
  } catch (error) {
    console.error('Decryption error:', error);
    throw error;
  }
}

/**
 * Check if encryption key is configured
 * @returns True if encryption key is available
 */
export function checkEncryptionSetup(): boolean {
  try {
    const key = Deno.env.get('ENCRYPTION_KEY');
    return key !== null && key !== '';
  } catch (error) {
    console.error('Encryption setup check error:', error);
    return false;
  }
}
