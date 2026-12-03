import Link from 'next/link';
import { Card } from '@ui/Card';
import { Button } from '@ui/Button';
import { Icon } from '@ui/Icon';
import { requirePagePermission } from '@security/rbac-guard';
import { getCoaAccounts } from '@modules/accounting/services/accounting.service';
import { CoaManagerSection } from '@modules/accounting/components/EntryModeSelector';

export default async function AccountingCoaPage() {
  const guard = await requirePagePermission({
    moduleId: 'accounting',
    pagePath: '/accounting/coa',
    action: 'read',
  });

  if (!guard.authorized) {
    return (
      <Card title="Akses Terbatas">
        <p className="text-xs text-danger">{guard.reason}</p>
      </Card>
    );
  }

  const coaAccounts = await getCoaAccounts();

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-text-primary">Bagan Akun (Chart of Accounts)</h1>
          <p className="text-xs text-text-muted">
            Daftar akun akuntansi terpusat untuk Jurnal Entry dan koneksi Master Metode Pembayaran
          </p>
        </div>
        <Link href="/accounting/payment-methods">
          <Button variant="secondary" size="sm">
            <Icon name="CreditCard" size={14} />
            <span>Atur Metode Pembayaran</span>
          </Button>
        </Link>
      </div>
      <CoaManagerSection
        initialCoaAccounts={coaAccounts}
        permissions={guard.permissions}
      />
    </div>
  );
}
