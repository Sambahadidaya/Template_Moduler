import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { getServerEnv } from '@/config/env.server';

/**
 * Membuat instance Supabase Server Client berbasis Cookie HttpOnly (@supabase/ssr).
 * Tidak pernah mengekspos SUPABASE_URL atau SUPABASE_ANON_KEY ke browser.
 */
export async function createSupabaseServerClient() {
  const env = getServerEnv();
  const cookieStore = await cookies();

  return createServerClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, {
              ...options,
              httpOnly: true,
              sameSite: 'lax',
              secure: process.env.NODE_ENV === 'production',
            });
          });
        } catch {
          // Diabaikan apabila dipanggil dari Server Component murni (read-only render)
        }
      },
    },
  });
}
