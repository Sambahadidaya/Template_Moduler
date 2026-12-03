import { Card } from '@ui/Card';
import { requirePagePermission } from '@security/rbac-guard';
import { getAuditLogsAndSettings } from '@modules/setting/actions/audit-log.action';
import { AuditLogManager } from '@modules/setting/components/AuditLogManager';

export default async function SettingAuditPage() {
  const guard = await requirePagePermission({
    moduleId: 'setting',
    pagePath: '/setting/audit',
    action: 'read',
  });

  if (!guard.authorized) {
    return (
      <Card title="Akses Terbatas">
        <p className="text-xs text-danger">{guard.reason}</p>
      </Card>
    );
  }

  const { logs, retention } = await getAuditLogsAndSettings();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-text-primary">
          Audit Log Keamanan & Retensi Otomatis
        </h1>
        <p className="text-xs text-text-muted">
          Periksa seluruh jejak aktivitas, hapus/format log, atau atur jadwal pembersihan otomatis (harian jam 12:00, mingguan, atau custom)
        </p>
      </div>

      <AuditLogManager initialLogs={logs} initialRetention={retention} />
    </div>
  );
}
