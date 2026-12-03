'use server';

import { loginCredentialsSchema } from '@/schemas/common.schema';
import { enforceRateLimit } from '@security/rate-limiter';
import { writeAuditLog } from '@security/audit-logger';
import { createSupabaseServerClient } from '@/supabase/server';
import { createSupabaseAdminClient } from '@/supabase/admin';

const GENERIC_AUTH_ERROR = 'Email/Username atau kata sandi tidak valid.';

/**
 * Autentikasi Admin CMS mendukung Switch Email <-> Username yang 100% bersumber dari Supabase Auth.
 * Dilengkapi proteksi Rate Limiter dan Anti-Account-Enumeration.
 */
export async function loginWithCredentialsAction(rawInput) {
  const parsed = loginCredentialsSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || GENERIC_AUTH_ERROR,
    };
  }

  const { identifierType, identifier, password } = parsed.data;
  const normalizedIdentifier = identifier.trim().toLowerCase();

  const rate = await enforceRateLimit('login', normalizedIdentifier);
  if (!rate.allowed) {
    return {
      ok: false,
      error: 'Terlalu banyak percobaan masuk. Silakan tunggu beberapa menit.',
    };
  }

  try {
    let targetEmail = normalizedIdentifier;

    if (identifierType === 'username') {
      const supabaseAdmin = createSupabaseAdminClient();
      const { data: rpcEmail } = await supabaseAdmin.rpc(
        'resolve_admin_email_by_username',
        { p_username: normalizedIdentifier }
      );

      if (rpcEmail) {
        targetEmail = String(rpcEmail).toLowerCase();
      } else {
        const { data: adminRow } = await supabaseAdmin
          .from('admins')
          .select('email')
          .ilike('username', normalizedIdentifier)
          .eq('is_active', true)
          .maybeSingle();

        if (!adminRow?.email) {
          const { data: usersList } = await supabaseAdmin.auth.admin.listUsers({
            page: 1,
            perPage: 200,
          });
          const matchedAuthUser = (usersList?.users || []).find(
            (u) =>
              String(u.user_metadata?.username || '').toLowerCase() === normalizedIdentifier ||
              String(u.email || '').split('@')[0].toLowerCase() === normalizedIdentifier
          );
          if (!matchedAuthUser?.email) {
            return { ok: false, error: GENERIC_AUTH_ERROR };
          }
          targetEmail = String(matchedAuthUser.email).toLowerCase();
        } else {
          targetEmail = String(adminRow.email).toLowerCase();
        }
      }
    }

    const supabase = await createSupabaseServerClient();
    const { data: signInData, error: signInErr } = await supabase.auth.signInWithPassword({
      email: targetEmail,
      password,
    });

    if (signInErr || !signInData?.user) {
      return { ok: false, error: GENERIC_AUTH_ERROR };
    }

    const supabaseAdmin = createSupabaseAdminClient();
    let { data: profile } = await supabaseAdmin
      .from('admins')
      .select('id, username, is_active, is_superadmin')
      .eq('id', signInData.user.id)
      .maybeSingle();

    if (!profile) {
      const meta = signInData.user.user_metadata || {};
      const derivedUsername = String(
        meta.username || signInData.user.email?.split('@')[0] || 'admin'
      )
        .toLowerCase()
        .replace(/[^a-z0-9_.-]/g, '')
        .slice(0, 32);

      const { data: restoredProfile } = await supabaseAdmin
        .from('admins')
        .upsert({
          id: signInData.user.id,
          username: derivedUsername.length >= 3 ? derivedUsername : `adm_${signInData.user.id.slice(0, 8)}`,
          email: String(signInData.user.email).toLowerCase(),
          full_name: String(meta.full_name || derivedUsername || 'Administrator').slice(0, 120),
          is_superadmin: Boolean(meta.is_superadmin),
          is_active: true,
        })
        .select('id, username, is_active, is_superadmin')
        .maybeSingle();

      profile = restoredProfile;
    }

    if (profile && profile.is_active === false) {
      await supabase.auth.signOut();
      return { ok: false, error: GENERIC_AUTH_ERROR };
    }

    await writeAuditLog({
      actorId: profile.id,
      moduleId: 'setting',
      actionName: 'ADMIN_LOGIN_SUCCESS',
      targetTable: 'admins',
      targetId: profile.id,
      payloadDiff: { method: identifierType, is_superadmin: profile.is_superadmin },
    });

    return { ok: true };
  } catch {
    return { ok: false, error: 'Layanan autentikasi sedang sibuk. Coba sesaat lagi.' };
  }
}

export async function logoutAction() {
  try {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  } catch {
    // Abaikan apabila sesi sudah kedaluwarsa
  }

  return { ok: true };
}
