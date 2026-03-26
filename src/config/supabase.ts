// ============================================
// Supabase Client Configuration
// ============================================

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { env } from './env';

let supabaseClient: SupabaseClient | null = null;
let supabaseAdminClient: SupabaseClient | null = null;

/**
 * Get the public Supabase client (uses anon key, respects RLS)
 */
export function getSupabase(): SupabaseClient {
  if (!supabaseClient) {
    if (!env.supabaseUrl || !env.supabaseAnonKey) {
      throw new Error(
        'Supabase URL and Anon Key are required. Set SUPABASE_URL and SUPABASE_ANON_KEY in .env'
      );
    }
    supabaseClient = createClient(env.supabaseUrl, env.supabaseAnonKey);
  }
  return supabaseClient;
}

/**
 * Get the admin Supabase client (uses service role key, bypasses RLS)
 * Use this for server-side operations like the bot pipeline.
 */
export function getSupabaseAdmin(): SupabaseClient {
  if (!supabaseAdminClient) {
    const key = env.supabaseServiceRoleKey || env.supabaseAnonKey;
    if (!env.supabaseUrl || !key) {
      throw new Error(
        'Supabase URL and Service Role Key are required. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env'
      );
    }
    supabaseAdminClient = createClient(env.supabaseUrl, key, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return supabaseAdminClient;
}
