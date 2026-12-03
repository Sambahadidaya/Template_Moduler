import { Card } from '@ui/Card';
import { requirePagePermission } from '@security/rbac-guard';
import { getCompleteAccountingSnapshot } from '@modules/accounting/services/accounting.service';
import { FinancialReportTable } from '@modules/accounting/components/FinancialReportTable';

export default async function AccountingReportsPage() {
  const guard = await requirePagePermission({
    moduleId: 'accounting',
    pagePath: '/accounting/reports',
    action: 'read',
  });

  if (!guard.authorized) {
    return (
      <Card title="Akses Terbatas">
        <p className="text-xs text-danger">{guard.reason}</p>
      </Card>
    );
  }

  const { reports } = await getCompleteAccountingSnapshot();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-text-primary">Laporan Keuangan Lengkap</h1>
        <p className="text-xs text-text-muted">
          Laporan Laba Rugi, Posisi Keuangan (Neraca), dan Laporan Arus Kas
        </p>
      </div>
      <FinancialReportTable mode="reports" data={reports} />
    </div>
  );
}
