import { Card } from '@ui/Card';
import { getSerializableBrandProps } from '@core/branding/brand.config';
import { getActiveModuleIds } from '@core/modules/registry';
import { getAllModuleManifests } from '@core/modules/module-loader';
import { requirePagePermission } from '@security/rbac-guard';
import { listAdminsWithAcl } from '@modules/setting/services/rbac-matrix.service';
import { SettingHubView } from '@modules/setting/views/SettingHubView';
import { createSupabaseAdminClient } from '@/supabase/admin';

export default async function SettingOverviewPage() {
  const guard = await requirePagePermission({
    moduleId: 'setting',
    pagePath: '/setting',
    action: 'read',
  });

  if (!guard.authorized) {
    return (
      <Card title="Akses Terbatas">
        <p className="text-xs text-danger">{guard.reason}</p>
      </Card>
    );
  }

  const allManifests = getAllModuleManifests();
  const activeModules = getActiveModuleIds();
  const admins = await listAdminsWithAcl();
  const superadminCount = admins.filter((a) => a.is_superadmin).length;

  let templateCount = 0;
  const auditCountsByModule = Object.fromEntries(allManifests.map((m) => [m.id, 0]));

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const [{ count: tplCnt }, { data: auditRows }] = await Promise.all([
      supabaseAdmin.from('print_templates').select('id', { count: 'exact', head: true }),
      supabaseAdmin.from('audit_logs').select('module_id').limit(1000),
    ]);

    templateCount = tplCnt || 0;
    if (Array.isArray(auditRows)) {
      for (const row of auditRows) {
        if (auditCountsByModule[row.module_id] !== undefined) {
          auditCountsByModule[row.module_id] += 1;
        }
      }
    }
  } catch {
    // Biarkan bernilai 0 bila tabel belum berisi data
  }

  const moduleStats = allManifests.map((manifest) => ({
    id: manifest.id,
    label: manifest.name || manifest.id,
    auditCount: Number(auditCountsByModule[manifest.id] || 0),
    routeCount: Array.isArray(manifest.routes) ? manifest.routes.length : 0,
  }));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-text-primary">Pengaturan Produk & Keamanan</h1>
        <p className="text-xs text-text-muted">
          Pusat kendali modul aktif, manajemen Superadmin/RBAC, sequence, audit log, webhook GAS, dan template PDF
        </p>
      </div>

      <SettingHubView
        brand={getSerializableBrandProps()}
        activeModules={activeModules}
        totalModules={allManifests.length}
        moduleStats={moduleStats}
        adminCount={admins.length}
        superadminCount={superadminCount}
        templateCount={templateCount}
      />
    </div>
  );
}
