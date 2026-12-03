import { Card } from '@ui/Card';
import { requirePagePermission } from '@security/rbac-guard';
import { getFinanceDashboardSummary } from '@modules/finance/services/cashflow.service';
import { FinanceDashboardView } from '@modules/finance/views/FinanceDashboardView';

export default async function FinanceDashboardPage() {
  const guard = await requirePagePermission({
    moduleId: 'finance',
    pagePath: '/finance',
    action: 'read',
  });

  if (!guard.authorized) {
    return (
      <Card title="Akses Terbatas">
        <p className="text-xs text-danger">{guard.reason}</p>
      </Card>
    );
  }

  const summary = await getFinanceDashboardSummary();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-text-primary">Dashboard Keuangan</h1>
        <p className="text-xs text-text-muted">
          Pemantauan arus kas terverifikasi, antrean pembayaran, dan dokumen resmi
        </p>
      </div>
      <FinanceDashboardView
        summary={summary}
        lastRefreshedAt={new Date().toISOString()}
      />
    </div>
  );
}
