import { getAllModuleManifests } from '@core/modules/module-loader';
import { createSupabaseAdminClient } from '@/supabase/admin';

export function buildAllModuleRoutesCatalog() {
  const manifests = getAllModuleManifests();
  const rows = [];
  for (const mod of manifests) {
    for (const route of mod.routes) {
      rows.push({
        module_id: mod.id,
        module_name: mod.name,
        page_path: route.path,
        label: route.label,
        requiresApprovalCap: Boolean(route.requiresApprovalCap),
      });
    }
  }
  return rows;
}

export function buildDefaultAclForNewAdmin() {
  return buildAllModuleRoutesCatalog().map((item) => ({
    module_id: item.module_id,
    page_path: item.page_path,
    can_read: item.module_id !== 'setting',
    can_write: false,
    can_edit: false,
    can_delete: false,
    can_approve: false,
  }));
}

export async function listAdminsWithAcl() {
  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { data, error } = await supabaseAdmin
      .from('admins')
      .select(
        'id, username, email, full_name, role_name, is_superadmin, is_active, created_at, admin_page_acl(module_id, page_path, can_read, can_write, can_edit, can_delete, can_approve)'
      )
      .order('created_at', { ascending: true });

    if (error || !Array.isArray(data)) return [];
    return data.map((adm) => ({
      ...adm,
      role_name: adm.role_name || (adm.is_superadmin ? 'Superadmin' : 'Admin'),
    }));
  } catch {
    return [];
  }
}
