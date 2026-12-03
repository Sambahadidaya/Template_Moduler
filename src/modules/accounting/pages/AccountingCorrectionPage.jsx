import { Card } from '@ui/Card';
import { requirePagePermission } from '@security/rbac-guard';
import {
  getAdjustingEntriesWithLines,
  getCoaAccounts,
  getCorrectingEntriesWithLines,
  getJournalEntriesWithLines,
} from '@modules/accounting/services/accounting.service';
import { JournalEntryEditor } from '@modules/accounting/components/JournalEntryEditor';

export default async function AccountingCorrectionPage() {
  const guard = await requirePagePermission({
    moduleId: 'accounting',
    pagePath: '/accounting/correction',
    action: 'read',
  });

  if (!guard.authorized) {
    return (
      <Card title="Akses Terbatas">
        <p className="text-xs text-danger">{guard.reason}</p>
      </Card>
    );
  }

  const [coaAccounts, correctingEntries, generalEntries, adjustingEntries] =
    await Promise.all([
      getCoaAccounts(),
      getCorrectingEntriesWithLines(),
      getJournalEntriesWithLines(),
      getAdjustingEntriesWithLines(),
    ]);

  const sourceEntries = [
    ...generalEntries.map((e) => ({ ...e, origin_kind: 'general' })),
    ...adjustingEntries.map((e) => ({ ...e, origin_kind: 'adjusting' })),
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-text-primary">Jurnal Koreksi</h1>
        <p className="text-xs text-text-muted">
          Koreksi kesalahan & pembalik atas Jurnal Umum maupun Jurnal Penyesuaian tanpa menghapus jejak audit
        </p>
      </div>
      <JournalEntryEditor
        variant="correction"
        coaAccounts={coaAccounts}
        journalEntries={correctingEntries}
        sourceEntriesForCorrection={sourceEntries}
      />
    </div>
  );
}
