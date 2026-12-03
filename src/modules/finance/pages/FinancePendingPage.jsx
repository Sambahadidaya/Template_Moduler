import { Card } from '@ui/Card';
import { requirePagePermission } from '@security/rbac-guard';
import { listPendingPaymentSubmissions } from '@modules/finance/services/cashflow.service';
import { PendingQueueTable } from '@modules/finance/components/PendingQueueTable';

export default async function FinancePendingPage() {
  const guard = await requirePagePermission({
    moduleId: 'finance',
    pagePath: '/finance/pending',
    action: 'read',
  });

  if (!guard.authorized) {
    return (
      <Card title="Akses Terbatas">
        <p className="text-xs text-danger">{guard.reason}</p>
      </Card>
    );
  }

  const pendingItems = await listPendingPaymentSubmissions();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-text-primary">Verifikasi Bukti Pembayaran</h1>
        <p className="text-xs text-text-muted">
          Persetujuan satu klik yang memicu penambahan Cash In, penerbitan nomor KWT/INV, dan posting jurnal otomatis
        </p>
      </div>
      <PendingQueueTable initialItems={pendingItems} />
    </div>
  );
}
