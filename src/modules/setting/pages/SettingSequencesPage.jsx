import { Card } from '@ui/Card';
import { requirePagePermission } from '@security/rbac-guard';
import { listAllSequenceStatuses } from '@modules/setting/services/sequence.service';
import { SequenceResetPanel } from '@modules/setting/components/SequenceResetPanel';

export default async function SettingSequencesPage() {
  const guard = await requirePagePermission({
    moduleId: 'setting',
    pagePath: '/setting/sequences',
    action: 'read',
  });

  if (!guard.authorized) {
    return (
      <Card title="Akses Terbatas">
        <p className="text-xs text-danger">{guard.reason}</p>
      </Card>
    );
  }

  const sequences = await listAllSequenceStatuses();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-text-primary">
          Penomoran Dokumen & Reset Sequence
        </h1>
        <p className="text-xs text-text-muted">
          Atur prefix, panjang digit, atau reset nilai sequence per kategori (misal Jurnal Umum ke urutan tertentu)
        </p>
      </div>

      <SequenceResetPanel initialSequences={sequences} />
    </div>
  );
}
