import { Card } from '@ui/Card';
import { requirePagePermission } from '@security/rbac-guard';
import { getCompleteAccountingSnapshot } from '@modules/accounting/services/accounting.service';
import { FinancialReportTable } from '@modules/accounting/components/FinancialReportTable';

export default async function AccountingWorksheetPage() {
  const guard = await requirePagePermission({
    moduleId: 'accounting',
    pagePath: '/accounting/worksheet',
    action: 'read',
  });

  if (!guard.authorized) {
    return (
      <Card title="Akses Terbatas">
        <p className="text-xs text-danger">{guard.reason}</p>
      </Card>
    );
  }

  const { worksheet } = await getCompleteAccountingSnapshot();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-text-primary">Neraca Lajur (Worksheet)</h1>
        <p className="text-xs text-text-muted">
          Kertas kerja distribusi saldo akun menuju Laporan Laba Rugi dan Neraca
        </p>
      </div>
      <FinancialReportTable mode="worksheet" data={worksheet} />
    </div>
  );
}
