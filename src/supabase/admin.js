import { createClient } from '@supabase/supabase-js';
import { getServerEnv } from '@/config/env.server';

let cachedAdminClient = null;

/**
 * Klien khusus operasi server berprivilese tinggi (resolusi username->email saat login,
 * pembuatan/penghapusan user di auth.users dari halaman Setting Admin, RPC SECURITY DEFINER, dan audit log).
 * DILARANG dipanggil dari komponen klien.
 */
export function createSupabaseAdminClient() {
  const env = getServerEnv();

  if (!cachedAdminClient) {
    cachedAdminClient = createClient(
      env.SUPABASE_URL,
      env.SUPABASE_SERVICE_ROLE_KEY,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );
  }

  return cachedAdminClient;
}
