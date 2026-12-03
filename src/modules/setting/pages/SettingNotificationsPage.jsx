import { Card } from '@ui/Card';
import { requirePagePermission } from '@security/rbac-guard';
import { getNotificationManagementData } from '@modules/setting/actions/notification.action';
import { NotificationSettingsPanel } from '@modules/setting/components/NotificationSettingsPanel';

export default async function SettingNotificationsPage() {
  const guard = await requirePagePermission({
    moduleId: 'setting',
    pagePath: '/setting/notifications',
    action: 'read',
  });

  if (!guard.authorized) {
    return (
      <Card title="Akses Terbatas">
        <p className="text-xs text-danger">{guard.reason}</p>
      </Card>
    );
  }

  const { settings, forms, logs, envStatus } = await getNotificationManagementData();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-text-primary">
          Notifikasi Gmail Otomatis & Rekapan Google Apps Script
        </h1>
        <p className="text-xs text-text-muted">
          Kirim email otomatis ke Gmail Admin saat formulir diisi serta kirim rekapan mingguan/bulanan/custom melalui Google Sheets Apps Script
        </p>
      </div>

      <NotificationSettingsPanel
        initialSettings={settings}
        forms={forms}
        initialLogs={logs}
        envStatus={envStatus}
      />
    </div>
  );
}
