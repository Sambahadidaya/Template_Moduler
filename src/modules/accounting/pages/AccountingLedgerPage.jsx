import { Card } from '@ui/Card';
import { Badge } from '@ui/Badge';
import { ExportMenu } from '@ui/ExportMenu';
import { ResponsiveDataTable } from '@/components/data-display/ResponsiveDataTable';
import { formatCurrencyIDR } from '@/lib/currency';
import { requirePagePermission } from '@security/rbac-guard';
import { getCompleteAccountingSnapshot } from '@modules/accounting/services/accounting.service';

export default async function AccountingLedgerPage() {
  const guard = await requirePagePermission({
    moduleId: 'accounting',
    pagePath: '/accounting/ledger',
    action: 'read',
  });

  if (!guard.authorized) {
    return (
      <Card title="Akses Terbatas">
        <p className="text-xs text-danger">{guard.reason}</p>
      </Card>
    );
  }

  const { ledger } = await getCompleteAccountingSnapshot();
  const activeLedgers = ledger.filter((acc) => acc.mutations.length > 0);

  const ledgerExportColumns = [
    { key: 'entry_date', header: 'Tanggal', widthWeight: 1 },
    { key: 'entry_number', header: 'No. Bukti', widthWeight: 1.3 },
    { key: 'source_label', header: 'Sumber', widthWeight: 1.1 },
    { key: 'description', header: 'Uraian', widthWeight: 2.2 },
    { key: 'debit', header: 'Debit', align: 'right', isNumeric: true, widthWeight: 1.3 },
    { key: 'credit', header: 'Kredit', align: 'right', isNumeric: true, widthWeight: 1.3 },
    { key: 'running_balance', header: 'Saldo Berjalan', align: 'right', isNumeric: true, widthWeight: 1.4 },
  ];

  const buildAccountSection = (acc) => ({
    title: `${acc.code} — ${acc.name}`,
    subtitle: `Saldo Normal: ${String(acc.normal_balance).toUpperCase()}`,
    columns: ledgerExportColumns,
    rows: acc.mutations.map((m) => ({
      entry_date: m.entry_date,
      entry_number: m.entry_number,
      source_label: m.source_label || 'Jurnal',
      description: m.description,
      debit: Number(m.debit) > 0 ? m.debit : '-',
      credit: Number(m.credit) > 0 ? m.credit : '-',
      running_balance: m.running_balance,
    })),
    footerRow: {
      entry_date: '',
      entry_number: '',
      source_label: '',
      description: `SALDO AKHIR (${String(acc.normal_balance).toUpperCase()})`,
      debit: acc.total_debit,
      credit: acc.total_credit,
      running_balance: acc.ending_balance,
    },
  });

  const multiTableSections = activeLedgers.map(buildAccountSection);

  const mutationColumns = [
    { key: 'entry_date', header: 'Tanggal' },
    { key: 'entry_number', header: 'No. Bukti' },
    { key: 'source_label', header: 'Sumber' },
    { key: 'description', header: 'Uraian' },
    {
      key: 'debit',
      header: 'Debit',
      align: 'right',
      render: (r) => (Number(r.debit) > 0 ? formatCurrencyIDR(r.debit) : '-'),
    },
    {
      key: 'credit',
      header: 'Kredit',
      align: 'right',
      render: (r) => (Number(r.credit) > 0 ? formatCurrencyIDR(r.credit) : '-'),
    },
    {
      key: 'running_balance',
      header: 'Saldo Berjalan',
      align: 'right',
      render: (r) => formatCurrencyIDR(r.running_balance),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-text-primary">Buku Besar (General Ledger)</h1>
          <p className="text-xs text-text-muted">
            Mutasi gabungan dari Jurnal Umum, Jurnal Penyesuaian, dan Jurnal Koreksi (dicetak multi-tabel per akun)
          </p>
        </div>
        {multiTableSections.length > 0 && (
          <ExportMenu
            moduleId="accounting"
            pagePath="/accounting/ledger"
            title="Buku Besar (General Ledger)"
            subtitle="Multi-Tabel per Akun Bagan Akun (COA)"
            filenameBase="buku-besar-multi-akun"
            label="Cetak Semua Akun"
            excelSheetMode="stacked"
            sections={multiTableSections}
          />
        )}
      </div>

      {activeLedgers.length === 0 ? (
        <Card title="Belum Ada Mutasi Buku Besar">
          <p className="text-xs text-text-muted">
            Mutasi akun tampil otomatis setelah Anda memposting Jurnal Umum, Penyesuaian, atau memverifikasi pembayaran Finance.
          </p>
        </Card>
      ) : (
        activeLedgers.map((acc) => (
          <Card
            key={acc.coa_id}
            title={`${acc.code} — ${acc.name}`}
            subtitle={`Saldo Normal: ${String(acc.normal_balance).toUpperCase()}`}
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="primary">
                  Saldo Akhir: {formatCurrencyIDR(acc.ending_balance)}
                </Badge>
                <ExportMenu
                  moduleId="accounting"
                  pagePath="/accounting/ledger"
                  title={`Buku Besar — ${acc.code} ${acc.name}`}
                  subtitle={`Saldo Normal: ${String(acc.normal_balance).toUpperCase()}`}
                  filenameBase={`buku-besar-${acc.code}`}
                  label="Cetak Akun Ini"
                  sections={[buildAccountSection(acc)]}
                />
              </div>
            }
          >
            <ResponsiveDataTable
              columns={mutationColumns}
              rows={acc.mutations}
              rowKey="id"
              footerRow={{
                description: `SALDO AKHIR (${String(acc.normal_balance).toUpperCase()})`,
                debit: formatCurrencyIDR(acc.total_debit || 0),
                credit: formatCurrencyIDR(acc.total_credit || 0),
                running_balance: formatCurrencyIDR(acc.ending_balance),
              }}
            />
          </Card>
        ))
      )}
    </div>
  );
}
