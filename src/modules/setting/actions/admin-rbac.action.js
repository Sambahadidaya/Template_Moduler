'use server';

import { revalidatePath } from 'next/cache';
import {
  createAdminAccountSchema,
  deleteAdminAccountSchema,
  updateAdminAccessSchema,
} from '../schemas/setting.schema';
import { enforceRateLimit } from '@security/rate-limiter';
import { requirePagePermission } from '@security/rbac-guard';
import { sanitizePlainText } from '@security/sanitizer';
import { writeAuditLog } from '@security/audit-logger';
import { createSupabaseAdminClient } from '@/supabase/admin';

/**
 * Membuat akun Admin atau Superadmin baru yang terhubung langsung ke Supabase Auth (auth.users)
 * sekaligus menyimpan username unik untuk Login Switch Email <-> Username.
 */
export async function createAdminAccountAction(rawInput) {
  const parsed = createAdminAccountSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message || 'Data akun admin tidak valid.' };
  }

  const rate = await enforceRateLimit('serverMutation');
  if (!rate.allowed) {
    return { ok: false, error: 'Terlalu banyak permintaan. Silakan coba sesaat lagi.' };
  }

  const guard = await requirePagePermission({
    moduleId: 'setting',
    pagePath: '/setting/admins',
    action: 'write',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  const cleanFullName = sanitizePlainText(parsed.data.full_name);
  const cleanUsername = parsed.data.username.toLowerCase();
  const cleanEmail = parsed.data.email.toLowerCase();
  const isSuperadmin = Boolean(parsed.data.is_superadmin);
  const cleanRoleName =
    sanitizePlainText(parsed.data.role_name || '') || (isSuperadmin ? 'Superadmin' : 'Admin');

  if (isSuperadmin && !guard.admin?.is_superadmin) {
    return { ok: false, error: 'Hanya Superadmin yang dapat membuat akun Superadmin baru.' };
  }

  try {
    const supabaseAdmin = createSupabaseAdminClient();

    const { data: existingUsername } = await supabaseAdmin
      .from('admins')
      .select('id')
      .ilike('username', cleanUsername)
      .maybeSingle();

    if (existingUsername) {
      return { ok: false, error: 'Username tersebut sudah digunakan oleh akun admin lain.' };
    }

    const { data: createdAuth, error: authErr } = await supabaseAdmin.auth.admin.createUser({
      email: cleanEmail,
      password: parsed.data.password,
      email_confirm: true,
      user_metadata: {
        username: cleanUsername,
        full_name: cleanFullName,
        role_name: cleanRoleName,
        is_superadmin: isSuperadmin,
      },
    });

    if (authErr || !createdAuth?.user) {
      return { ok: false, error: 'Gagal mendaftarkan akun pada layanan autentikasi.' };
    }

    const userId = createdAuth.user.id;

    const { error: upsertErr } = await supabaseAdmin.from('admins').upsert({
      id: userId,
      username: cleanUsername,
      email: cleanEmail,
      full_name: cleanFullName,
      role_name: cleanRoleName,
      is_superadmin: isSuperadmin,
      is_active: true,
    });

    if (upsertErr) {
      return { ok: false, error: 'Gagal menyimpan profil admin ke basis data.' };
    }

    if (!isSuperadmin && parsed.data.page_acl.length > 0) {
      const aclRows = parsed.data.page_acl.map((item) => ({
        admin_id: userId,
        module_id: item.module_id,
        page_path: item.page_path,
        can_read: item.can_read,
        can_write: item.can_write,
        can_edit: item.can_edit,
        can_delete: item.can_delete,
        can_approve: item.can_approve,
      }));
      await supabaseAdmin.from('admin_page_acl').upsert(aclRows, {
        onConflict: 'admin_id,page_path',
      });
    }

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'setting',
      actionName: 'CREATE_ADMIN_ACCOUNT',
      targetTable: 'admins',
      targetId: userId,
      payloadDiff: {
        username: cleanUsername,
        email: cleanEmail,
        role_name: cleanRoleName,
        is_superadmin: isSuperadmin,
      },
    });

    revalidatePath('/setting/admins');
    return {
      ok: true,
      admin: {
        id: userId,
        username: cleanUsername,
        email: cleanEmail,
        full_name: cleanFullName,
        role_name: cleanRoleName,
        is_superadmin: isSuperadmin,
        is_active: true,
        admin_page_acl: parsed.data.page_acl,
      },
    };
  } catch {
    return { ok: false, error: 'Terjadi gangguan saat menyimpan akun admin baru.' };
  }
}

export async function updateAdminAccessAction(rawInput) {
  const parsed = updateAdminAccessSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message || 'Payload RBAC tidak valid.' };
  }

  const guard = await requirePagePermission({
    moduleId: 'setting',
    pagePath: '/setting/admins',
    action: 'edit',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  if (parsed.data.is_superadmin && !guard.admin?.is_superadmin) {
    return { ok: false, error: 'Hanya Superadmin yang boleh mengubah status Superadmin.' };
  }

  const cleanRoleName = parsed.data.role_name
    ? sanitizePlainText(parsed.data.role_name)
    : undefined;

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const updatePayload = {
      is_superadmin: parsed.data.is_superadmin,
      is_active: parsed.data.is_active,
      updated_at: new Date().toISOString(),
    };
    if (cleanRoleName) {
      updatePayload.role_name = cleanRoleName;
    }

    await supabaseAdmin
      .from('admins')
      .update(updatePayload)
      .eq('id', parsed.data.admin_id);

    await supabaseAdmin.from('admin_page_acl').delete().eq('admin_id', parsed.data.admin_id);

    if (!parsed.data.is_superadmin && parsed.data.page_acl.length > 0) {
      await supabaseAdmin.from('admin_page_acl').insert(
        parsed.data.page_acl.map((item) => ({
          admin_id: parsed.data.admin_id,
          module_id: item.module_id,
          page_path: item.page_path,
          can_read: item.can_read,
          can_write: item.can_write,
          can_edit: item.can_edit,
          can_delete: item.can_delete,
          can_approve: item.can_approve,
        }))
      );
    }

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'setting',
      actionName: 'UPDATE_ADMIN_ACL',
      targetTable: 'admin_page_acl',
      targetId: parsed.data.admin_id,
      payloadDiff: {
        role_name: cleanRoleName,
        is_superadmin: parsed.data.is_superadmin,
        is_active: parsed.data.is_active,
      },
    });

    revalidatePath('/setting/admins');
    return { ok: true };
  } catch {
    return { ok: false, error: 'Gagal memperbarui hak akses admin.' };
  }
}

export async function deleteAdminAccountAction(rawInput) {
  const parsed = deleteAdminAccountSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'ID akun admin tidak valid.' };
  }

  const rate = await enforceRateLimit('hardDelete');
  if (!rate.allowed) {
    return { ok: false, error: 'Terlalu banyak permintaan penghapusan akun.' };
  }

  const guard = await requirePagePermission({
    moduleId: 'setting',
    pagePath: '/setting/admins',
    action: 'delete',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  if (parsed.data.admin_id === guard.admin?.id) {
    return { ok: false, error: 'Anda tidak dapat menghapus akun Anda sendiri yang sedang aktif login.' };
  }

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { data: targetAdmin } = await supabaseAdmin
      .from('admins')
      .select('id, username, email, full_name, is_superadmin, is_active')
      .eq('id', parsed.data.admin_id)
      .maybeSingle();

    if (!targetAdmin) {
      return { ok: false, error: 'Akun admin tidak ditemukan.' };
    }

    if (targetAdmin.is_superadmin && !guard.admin?.is_superadmin) {
      return { ok: false, error: 'Hanya Superadmin yang dapat menghapus akun Superadmin lain.' };
    }

    if (targetAdmin.is_superadmin) {
      const { count } = await supabaseAdmin
        .from('admins')
        .select('id', { count: 'exact', head: true })
        .eq('is_superadmin', true)
        .eq('is_active', true);

      if ((count ?? 0) <= 1) {
        return { ok: false, error: 'Tidak dapat menghapus satu-satunya Superadmin aktif terakhir.' };
      }
    }

    await supabaseAdmin.auth.admin.deleteUser(parsed.data.admin_id);
    await supabaseAdmin.from('admins').delete().eq('id', parsed.data.admin_id);

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'setting',
      actionName: 'DELETE_ADMIN_ACCOUNT',
      targetTable: 'admins',
      targetId: parsed.data.admin_id,
      payloadDiff: {
        username: targetAdmin.username,
        email: targetAdmin.email,
        full_name: targetAdmin.full_name,
        is_superadmin: targetAdmin.is_superadmin,
      },
    });

    revalidatePath('/setting');
    revalidatePath('/setting/admins');
    return { ok: true };
  } catch {
    return { ok: false, error: 'Gagal menghapus akun admin dari sistem autentikasi.' };
  }
}
