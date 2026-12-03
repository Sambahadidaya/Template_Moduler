import { Card } from '@ui/Card';
import { requirePagePermission } from '@security/rbac-guard';
import {
  getCoaAccounts,
  getJournalEntriesWithLines,
} from '@modules/accounting/services/accounting.service';
import { JournalEntryEditor } from '@modules/accounting/components/JournalEntryEditor';

export default async function AccountingJournalPage() {
  const guard = await requirePagePermission({
    moduleId: 'accounting',
    pagePath: '/accounting/journal',
    action: 'read',
  });

  if (!guard.authorized) {
    return (
      <Card title="Akses Terbatas">
        <p className="text-xs text-danger">{guard.reason}</p>
      </Card>
    );
  }

  const [coaAccounts, journalEntries] = await Promise.all([
    getCoaAccounts(),
    getJournalEntriesWithLines(),
  ]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-text-primary">Jurnal Umum</h1>
        <p className="text-xs text-text-muted">
          Daftar jurnal transaksi harian terposting dalam format tabel standar akuntansi
        </p>
      </div>
      <JournalEntryEditor
        variant="general"
        coaAccounts={coaAccounts}
        journalEntries={journalEntries}
      />
    </div>
  );
}
