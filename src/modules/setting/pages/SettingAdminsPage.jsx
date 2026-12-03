import { Card } from '@ui/Card';
import { requirePagePermission } from '@security/rbac-guard';
import {
  buildAllModuleRoutesCatalog,
  buildDefaultAclForNewAdmin,
  listAdminsWithAcl,
} from '@modules/setting/services/rbac-matrix.service';
import { AdminPermissionMatrix } from '@modules/setting/components/AdminPermissionMatrix';

export default async function SettingAdminsPage() {
  const guard = await requirePagePermission({
    moduleId: 'setting',
    pagePath: '/setting/admins',
    action: 'read',
  });

  if (!guard.authorized) {
    return (
      <Card title="Akses Terbatas">
        <p className="text-xs text-danger">{guard.reason}</p>
      </Card>
    );
  }

  const admins = await listAdminsWithAcl();
  const routesCatalog = buildAllModuleRoutesCatalog();
  const defaultAclTemplate = buildDefaultAclForNewAdmin();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-text-primary">Manajemen Akun Admin & RBAC</h1>
        <p className="text-xs text-text-muted">
          Kelola akun Email & Username Supabase Auth, role Superadmin bebas hambatan, serta izin per halaman
        </p>
      </div>

      <AdminPermissionMatrix
        initialAdmins={admins}
        routesCatalog={routesCatalog}
        defaultAclTemplate={defaultAclTemplate}
        currentAdminId={guard.admin?.id || ''}
        isCurrentUserSuperadmin={Boolean(guard.admin?.is_superadmin)}
      />
    </div>
  );
}
