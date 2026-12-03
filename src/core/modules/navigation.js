import { getEnabledModuleManifests } from './module-loader';

/**
 * Menghasilkan pohon menu Sidebar Dinamis berdasarkan:
 * 1. Status aktif modul di registry.js
 * 2. Hak akses RBAC halaman (atau bypass penuh apabila admin.is_superadmin === true)
 */
export function buildSidebarNavigation({ admin = null, runtimeOverrides = null } = {}) {
  const isSuperadmin = Boolean(admin?.is_superadmin);
  const pageAclList = Array.isArray(admin?.page_acl) ? admin.page_acl : [];

  const canReadPage = (moduleId, routePath) => {
    if (isSuperadmin) return true;
    if (!admin) return false;
    return pageAclList.some(
      (acl) =>
        acl.module_id === moduleId &&
        acl.can_read === true &&
        (acl.page_path === routePath || acl.page_path === `/${moduleId}/*`)
    );
  };

  const sections = [
    {
      id: 'executive',
      title: 'Ringkasan Utama',
      items: [
        {
          path: '/',
          label: 'Dashboard Eksekutif',
          icon: 'LayoutDashboard',
        },
      ],
    },
  ];

  const enabledModules = getEnabledModuleManifests(runtimeOverrides);

  for (const mod of enabledModules) {
    const visibleRoutes = mod.routes.filter((route) => canReadPage(mod.id, route.path));
    if (visibleRoutes.length > 0) {
      sections.push({
        id: mod.id,
        title: mod.name,
        icon: mod.icon,
        items: visibleRoutes.map((route) => ({
          path: route.path,
          label: route.label,
          icon: route.icon,
        })),
      });
    }
  }

  return sections;
}
