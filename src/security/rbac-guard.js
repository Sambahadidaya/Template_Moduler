import { cache } from 'react';
import { createSupabaseServerClient } from '@/supabase/server';
import { isModuleEnabled } from '@core/modules/registry';

/**
 * Mengambil profil admin yang sedang login beserta daftar ACL-nya.
 * Dibungkus React cache() agar layout.jsx dan page.jsx berbagi hasil dalam 1 request (navigasi lebih cepat).
 */
export const getAuthenticatedAdminProfile = cache(async function fetchAuthenticatedAdminProfile() {
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser();

    if (authErr || !user) return null;

    const { data: adminRow, error: profileErr } = await supabase
      .from('admins')
      .select(
        'id, username, email, full_name, role_name, is_superadmin, is_active, admin_module_permissions(module_id, role_level), admin_page_acl(module_id, page_path, can_read, can_write, can_edit, can_delete, can_approve)'
      )
      .eq('id', user.id)
      .single();

    if (profileErr || !adminRow) {
      const meta = user.user_metadata || {};
      const isSuper = Boolean(meta.is_superadmin);
      return {
        id: user.id,
        username: String(meta.username || user.email?.split('@')[0] || 'admin').toLowerCase(),
        email: user.email,
        full_name: meta.full_name || 'Administrator',
        role_name: meta.role_name || (isSuper ? 'Superadmin' : 'Admin'),
        is_superadmin: isSuper,
        is_active: true,
        module_permissions: [],
        page_acl: [],
      };
    }

    if (!adminRow.is_active) {
      return null;
    }

    return {
      id: adminRow.id,
      username: adminRow.username,
      email: adminRow.email,
      full_name: adminRow.full_name,
      role_name: adminRow.role_name || (adminRow.is_superadmin ? 'Superadmin' : 'Admin'),
      is_superadmin: Boolean(adminRow.is_superadmin),
      is_active: Boolean(adminRow.is_active),
      module_permissions: adminRow.admin_module_permissions || [],
      page_acl: adminRow.admin_page_acl || [],
    };
  } catch {
    return null;
  }
});

/**
 * Verifikasi Granular RBAC Level Modul & Halaman.
 * Role khusus Superadmin (is_superadmin === true) bebas hambatan di seluruh modul & halaman.
 */
export async function requirePagePermission({
  moduleId,
  pagePath,
  action = 'read', // 'read' | 'write' | 'edit' | 'delete' | 'approve'
}) {
  if (moduleId && !isModuleEnabled(moduleId)) {
    return {
      authorized: false,
      reason: `Modul "${moduleId}" sedang dinonaktifkan pada konfigurasi produk.`,
      admin: null,
    };
  }

  const admin = await getAuthenticatedAdminProfile();
  if (!admin) {
    return {
      authorized: false,
      reason: 'Sesi autentikasi tidak ditemukan atau telah berakhir.',
      admin: null,
    };
  }

  // SUPERADMIN UNRESTRICTED BYPASS
  if (admin.is_superadmin === true) {
    return {
      authorized: true,
      admin,
      permissions: {
        can_read: true,
        can_write: true,
        can_edit: true,
        can_delete: true,
        can_approve: true,
        is_superadmin: true,
      },
    };
  }

  if (!moduleId) {
    return {
      authorized: true,
      admin,
      permissions: {
        can_read: true,
        can_write: false,
        can_edit: false,
        can_delete: false,
        can_approve: false,
        is_superadmin: false,
      },
    };
  }

  const matchedAcl = (admin.page_acl || []).find(
    (acl) =>
      acl.module_id === moduleId &&
      (acl.page_path === pagePath || acl.page_path === `/${moduleId}/*`)
  );

  if (!matchedAcl) {
    return {
      authorized: false,
      reason: 'Anda tidak memiliki hak akses ke halaman ini.',
      admin,
    };
  }

  const actionMap = {
    read: Boolean(matchedAcl.can_read),
    write: Boolean(matchedAcl.can_write),
    edit: Boolean(matchedAcl.can_edit),
    delete: Boolean(matchedAcl.can_delete),
    approve: Boolean(matchedAcl.can_approve),
  };

  if (!actionMap[action]) {
    return {
      authorized: false,
      reason: `Akses "${action}" ditolak untuk halaman ${pagePath}.`,
      admin,
    };
  }

  return {
    authorized: true,
    admin,
    permissions: {
      can_read: Boolean(matchedAcl.can_read),
      can_write: Boolean(matchedAcl.can_write),
      can_edit: Boolean(matchedAcl.can_edit),
      can_delete: Boolean(matchedAcl.can_delete),
      can_approve: Boolean(matchedAcl.can_approve),
      is_superadmin: false,
    },
  };
}
