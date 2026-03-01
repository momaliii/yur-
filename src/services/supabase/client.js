import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// #region agent log
fetch('http://127.0.0.1:7243/ingest/d9299726-8b9a-48a4-857c-1a92db840895',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'client.js:init',message:'Supabase client init',data:{hasUrl:!!supabaseUrl,hasAnonKey:!!supabaseAnonKey,urlValue:supabaseUrl,anonKeyPrefix:supabaseAnonKey?.slice(0,30),anonKeyLength:supabaseAnonKey?.length},timestamp:Date.now(),sessionId:'debug-session',hypothesisId:'A,B'})}).catch(()=>{});
// #endregion
if (!supabaseUrl || !supabaseAnonKey) {
  console.warn('Missing Supabase env vars: VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY');
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
});

