import { Card } from '@ui/Card';
import { requirePagePermission } from '@security/rbac-guard';
import { isModuleEnabled } from '@core/modules/registry';
import { listFinanceTransactions } from '@modules/finance/services/cashflow.service';
import { getCoaAccounts } from '@modules/accounting/services/accounting.service';
import { getAiSettings } from '@modules/ai/services/ai-config.service';
import { TransactionsLedgerSection } from '@modules/finance/components/TransactionFormModal';

export default async function FinanceTransactionsPage() {
  const guard = await requirePagePermission({
    moduleId: 'finance',
    pagePath: '/finance/transactions',
    action: 'read',
  });

  if (!guard.authorized) {
    return (
      <Card title="Akses Terbatas">
        <p className="text-xs text-danger">{guard.reason}</p>
      </Card>
    );
  }

  const aiModuleActive = isModuleEnabled('ai');
  const [transactions, coaAccounts, aiSettings] = await Promise.all([
    listFinanceTransactions(),
    getCoaAccounts(),
    aiModuleActive ? getAiSettings() : Promise.resolve(null),
  ]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-text-primary">Transaksi Pemasukan & Pengeluaran</h1>
        <p className="text-xs text-text-muted">
          Pencatatan kas manual dan hasil verifikasi formulir dengan presisi NUMERIC(18,2)
        </p>
      </div>
      <TransactionsLedgerSection
        initialTransactions={transactions}
        coaAccounts={coaAccounts}
        aiFinanceHelperEnabled={Boolean(
          aiModuleActive && aiSettings?.route_finance_helper_enabled
        )}
        aiFinanceHelperAutoFill={Boolean(
          aiModuleActive && aiSettings?.route_finance_helper_auto_fill
        )}
      />
    </div>
  );
}
