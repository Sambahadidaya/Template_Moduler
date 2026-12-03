import { Card } from '@ui/Card';
import { requirePagePermission } from '@security/rbac-guard';
import {
  getAdjustingEntriesWithLines,
  getCoaAccounts,
} from '@modules/accounting/services/accounting.service';
import { JournalEntryEditor } from '@modules/accounting/components/JournalEntryEditor';

export default async function AccountingAdjustingPage() {
  const guard = await requirePagePermission({
    moduleId: 'accounting',
    pagePath: '/accounting/adjusting',
    action: 'read',
  });

  if (!guard.authorized) {
    return (
      <Card title="Akses Terbatas">
        <p className="text-xs text-danger">{guard.reason}</p>
      </Card>
    );
  }

  const [coaAccounts, adjustingEntries] = await Promise.all([
    getCoaAccounts(),
    getAdjustingEntriesWithLines(),
  ]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-text-primary">Jurnal Penyesuaian</h1>
        <p className="text-xs text-text-muted">
          Pencatatan akrual, depresiasi, perlengkapan, dan alokasi akhir periode
        </p>
      </div>
      <JournalEntryEditor
        variant="adjusting"
        coaAccounts={coaAccounts}
        journalEntries={adjustingEntries}
      />
    </div>
  );
}
