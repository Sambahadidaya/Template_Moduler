import Link from 'next/link';
import { Card } from '@ui/Card';
import { Button } from '@ui/Button';
import { Icon } from '@ui/Icon';
import { requirePagePermission } from '@security/rbac-guard';
import { listFinanceTransactions } from '@modules/finance/services/cashflow.service';
import { DocumentPrintCenter } from '@modules/finance/components/PrintPreviewDialog';

export default async function FinanceDocumentsPage() {
  const guard = await requirePagePermission({
    moduleId: 'finance',
    pagePath: '/finance/documents',
    action: 'read',
  });

  if (!guard.authorized) {
    return (
      <Card title="Akses Terbatas">
        <p className="text-xs text-danger">{guard.reason}</p>
      </Card>
    );
  }

  const transactions = await listFinanceTransactions();

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-text-primary">Kwitansi & Invoice Resmi</h1>
          <p className="text-xs text-text-muted">
            Cetak dokumen transaksi berstatus valid lengkap dengan tanda tangan QR kriptografi
          </p>
        </div>
        <Link href="/finance/design-kwt-inv">
          <Button variant="secondary" size="sm">
            <Icon name="LayoutTemplate" size={14} />
            <span>Desain Kwitansi & Invoice</span>
          </Button>
        </Link>
      </div>
      <DocumentPrintCenter transactions={transactions} />
    </div>
  );
}
