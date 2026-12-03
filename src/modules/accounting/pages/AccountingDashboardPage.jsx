import { Card } from '@ui/Card';
import { requirePagePermission } from '@security/rbac-guard';
import { getCompleteAccountingSnapshot } from '@modules/accounting/services/accounting.service';
import { AccountingHubView } from '@modules/accounting/views/AccountingHubView';

export default async function AccountingDashboardPage() {
  const guard = await requirePagePermission({
    moduleId: 'accounting',
    pagePath: '/accounting',
    action: 'read',
  });

  if (!guard.authorized) {
    return (
      <Card title="Akses Terbatas">
        <p className="text-xs text-danger">{guard.reason}</p>
      </Card>
    );
  }

  const snapshot = await getCompleteAccountingSnapshot();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-text-primary">Dashboard Akuntansi</h1>
        <p className="text-xs text-text-muted">
          Ringkasan saldo COA, mode Multi-Entry, dan konsolidasi laporan keuangan
        </p>
      </div>
      <AccountingHubView
        snapshot={snapshot}
        lastRefreshedAt={new Date().toISOString()}
      />
    </div>
  );
}
