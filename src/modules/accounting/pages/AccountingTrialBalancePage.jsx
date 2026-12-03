import { Card } from '@ui/Card';
import { requirePagePermission } from '@security/rbac-guard';
import { getCompleteAccountingSnapshot } from '@modules/accounting/services/accounting.service';
import { FinancialReportTable } from '@modules/accounting/components/FinancialReportTable';

export default async function AccountingTrialBalancePage() {
  const guard = await requirePagePermission({
    moduleId: 'accounting',
    pagePath: '/accounting/trial-balance',
    action: 'read',
  });

  if (!guard.authorized) {
    return (
      <Card title="Akses Terbatas">
        <p className="text-xs text-danger">{guard.reason}</p>
      </Card>
    );
  }

  const { trialBalance } = await getCompleteAccountingSnapshot();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-text-primary">Neraca Saldo (Trial Balance)</h1>
        <p className="text-xs text-text-muted">
          Verifikasi keseimbangan matematis antara total saldo Debit dan Kredit
        </p>
      </div>
      <FinancialReportTable mode="trial-balance" data={trialBalance} />
    </div>
  );
}
