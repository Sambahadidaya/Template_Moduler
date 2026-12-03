import Link from 'next/link';
import { Card } from '@ui/Card';
import { Button } from '@ui/Button';
import { Icon } from '@ui/Icon';
import { requirePagePermission } from '@security/rbac-guard';
import { getCoaAccounts } from '@modules/accounting/services/accounting.service';
import { listPaymentMethods } from '@modules/accounting/services/payment-method.service';
import { PaymentMethodManager } from '@modules/accounting/components/PaymentMethodManager';

export default async function AccountingPaymentMethodsPage() {
  const guard = await requirePagePermission({
    moduleId: 'accounting',
    pagePath: '/accounting/payment-methods',
    action: 'read',
  });

  if (!guard.authorized) {
    return (
      <Card title="Akses Terbatas">
        <p className="text-xs text-danger">{guard.reason}</p>
      </Card>
    );
  }

  const [paymentMethods, coaAccounts] = await Promise.all([
    listPaymentMethods(),
    getCoaAccounts(),
  ]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-text-primary">Master Metode Pembayaran</h1>
          <p className="text-xs text-text-muted">
            Kelola rekening bank (SeaBank, dll.), nomor E-Wallet (DANA, OVO), gambar QRIS, dan kas tunai yang terhubung langsung ke Bagan Akun (COA)
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/accounting/coa">
            <Button variant="secondary" size="sm">
              <Icon name="FolderKanban" size={14} />
              <span>Bagan Akun (COA)</span>
            </Button>
          </Link>
          <Link href="/form/builder/new">
            <Button variant="secondary" size="sm">
              <Icon name="FileText" size={14} />
              <span>Buka Form Builder</span>
            </Button>
          </Link>
        </div>
      </div>

      <PaymentMethodManager
        initialPaymentMethods={paymentMethods}
        coaAccounts={coaAccounts}
      />
    </div>
  );
}
