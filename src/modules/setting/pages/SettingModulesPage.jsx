import { Card } from '@ui/Card';
import { Badge } from '@ui/Badge';
import { getAllModuleManifests } from '@core/modules/module-loader';
import { isModuleEnabled } from '@core/modules/registry';
import { requirePagePermission } from '@security/rbac-guard';
import { getAccountingSettings } from '@modules/accounting/services/accounting.service';
import { EntryModeSelector } from '@modules/accounting/components/EntryModeSelector';

export default async function SettingModulesPage() {
  const guard = await requirePagePermission({
    moduleId: 'setting',
    pagePath: '/setting/modules',
    action: 'read',
  });

  if (!guard.authorized) {
    return (
      <Card title="Akses Terbatas">
        <p className="text-xs text-danger">{guard.reason}</p>
      </Card>
    );
  }

  const manifests = getAllModuleManifests();
  const accountingSettings = await getAccountingSettings();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-text-primary">Status Modul & Mode Akuntansi</h1>
        <p className="text-xs text-text-muted">
          Daftar modul terdaftar pada src/core/modules/registry.js dan konfigurasi pencatatan jurnal
        </p>
      </div>

      <Card
        title="Registri Modul Bisnis"
        subtitle="Rute modul nonaktif diblokir otomatis pada lapisan src/proxy.js"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {manifests.map((mod) => {
            const active = isModuleEnabled(mod.id);
            return (
              <div
                key={mod.id}
                className="flex items-start justify-between gap-3 rounded-lg border border-border-subtle bg-surface-muted p-4"
              >
                <div>
                  <p className="text-sm font-semibold text-text-primary">{mod.name}</p>
                  <p className="mt-0.5 text-xs text-text-secondary">{mod.shortDescription}</p>
                  <p className="mt-1 font-mono text-[11px] text-text-muted">
                    Prefix: {mod.basePath} ({mod.routes.length} rute)
                  </p>
                </div>
                <Badge variant={active ? 'success' : 'neutral'}>
                  {active ? 'Aktif' : 'Nonaktif'}
                </Badge>
              </div>
            );
          })}
        </div>
      </Card>

      <EntryModeSelector initialSettings={accountingSettings} />
    </div>
  );
}
