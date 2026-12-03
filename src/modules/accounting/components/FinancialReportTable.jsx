'use client';

import { useState } from 'react';
import { Card } from '@ui/Card';
import { Badge } from '@ui/Badge';
import { ExportMenu } from '@ui/ExportMenu';
import { ResponsiveDataTable } from '@/components/data-display/ResponsiveDataTable';
import { formatCurrencyIDR } from '@/lib/currency';

export function FinancialReportTable({ mode = 'trial-balance', data }) {
  const [tbStage, setTbStage] = useState('adjusted'); // 'unadjusted' | 'adjusted'

  if (mode === 'trial-balance') {
    const activeSet =
      tbStage === 'unadjusted'
        ? data?.unadjusted || data
        : data?.adjusted || data;

    const columns = [
      { key: 'code', header: 'Kode Akun' },
      { key: 'name', header: 'Nama Akun COA' },
      {
        key: 'account_type',
        header: 'Kelompok',
        render: (r) => String(r.account_type || '').toUpperCase(),
      },
      {
        key: 'debit_balance',
        header: 'Saldo Debit',
        align: 'right',
        render: (r) => formatCurrencyIDR(r.debit_balance),
      },
      {
        key: 'credit_balance',
        header: 'Saldo Kredit',
        align: 'right',
        render: (r) => formatCurrencyIDR(r.credit_balance),
      },
    ];

    const exportCols = [
      { key: 'code', header: 'Kode Akun', widthWeight: 1 },
      { key: 'name', header: 'Nama Akun COA', widthWeight: 2.2 },
      { key: 'account_type', header: 'Kelompok', widthWeight: 1 },
      { key: 'debit_balance', header: 'Saldo Debit', align: 'right', isNumeric: true, widthWeight: 1.5 },
      { key: 'credit_balance', header: 'Saldo Kredit', align: 'right', isNumeric: true, widthWeight: 1.5 },
    ];

    const stageLabel =
      tbStage === 'unadjusted'
        ? 'Sebelum Penyesuaian'
        : 'Setelah Penyesuaian';

    const mappedRows = (activeSet?.rows || []).map((r) => ({
      ...r,
      account_type: String(r.account_type || '').toUpperCase(),
    }));

    return (
      <Card
        title={`Neraca Saldo (${stageLabel})`}
        subtitle="Verifikasi keseimbangan matematis seluruh saldo akun Buku Besar"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-md border border-border-strong bg-surface-muted p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setTbStage('unadjusted')}
                className={`rounded px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                  tbStage === 'unadjusted'
                    ? 'bg-surface text-text-primary border border-border-subtle'
                    : 'text-text-muted hover:text-text-primary'
                }`}
              >
                Sebelum Penyesuaian
              </button>
              <button
                type="button"
                onClick={() => setTbStage('adjusted')}
                className={`rounded px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                  tbStage === 'adjusted'
                    ? 'bg-surface text-text-primary border border-border-subtle'
                    : 'text-text-muted hover:text-text-primary'
                }`}
              >
                Setelah Penyesuaian
              </button>
            </div>

            <Badge variant={activeSet?.is_balanced ? 'primary' : 'danger'}>
              {activeSet?.is_balanced ? 'Seimbang' : 'Selisih'}
            </Badge>

            <ExportMenu
              moduleId="accounting"
              pagePath="/accounting/trial-balance"
              title={`Neraca Saldo (${stageLabel})`}
              subtitle="Disusun sesuai tampilan Neraca Saldo"
              filenameBase={`neraca-saldo-${tbStage}`}
              columns={exportCols}
              rows={mappedRows}
              footerRow={{
                code: '',
                name: 'TOTAL NERACA SALDO',
                account_type: '',
                debit_balance: activeSet?.total_debit || '0.00',
                credit_balance: activeSet?.total_credit || '0.00',
              }}
            />
          </div>
        }
      >
        <ResponsiveDataTable
          columns={columns}
          rows={activeSet?.rows || []}
          rowKey="coa_id"
          footerRow={{
            name: 'TOTAL NERACA SALDO',
            debit_balance: formatCurrencyIDR(activeSet?.total_debit || 0),
            credit_balance: formatCurrencyIDR(activeSet?.total_credit || 0),
          }}
        />
      </Card>
    );
  }

  if (mode === 'worksheet') {
    const totals = data?.totals || {};
    const columns = [
      { key: 'code', header: 'Kode' },
      { key: 'name', header: 'Nama Akun' },
      { key: 'ns_debit', header: 'NS (D)', align: 'right', render: (r) => formatCurrencyIDR(r.ns_debit) },
      { key: 'ns_credit', header: 'NS (K)', align: 'right', render: (r) => formatCurrencyIDR(r.ns_credit) },
      { key: 'adj_debit', header: 'Peny. (D)', align: 'right', render: (r) => formatCurrencyIDR(r.adj_debit) },
      { key: 'adj_credit', header: 'Peny. (K)', align: 'right', render: (r) => formatCurrencyIDR(r.adj_credit) },
      { key: 'nsd_debit', header: 'NSD (D)', align: 'right', render: (r) => formatCurrencyIDR(r.nsd_debit) },
      { key: 'nsd_credit', header: 'NSD (K)', align: 'right', render: (r) => formatCurrencyIDR(r.nsd_credit) },
      { key: 'income_debit', header: 'L/R (D)', align: 'right', render: (r) => formatCurrencyIDR(r.income_debit) },
      { key: 'income_credit', header: 'L/R (K)', align: 'right', render: (r) => formatCurrencyIDR(r.income_credit) },
      { key: 'balance_debit', header: 'Neraca (D)', align: 'right', render: (r) => formatCurrencyIDR(r.balance_debit) },
      { key: 'balance_credit', header: 'Neraca (K)', align: 'right', render: (r) => formatCurrencyIDR(r.balance_credit) },
    ];

    const exportCols = [
      { key: 'code', header: 'Kode', widthWeight: 0.8 },
      { key: 'name', header: 'Nama Akun', widthWeight: 1.8 },
      { key: 'ns_debit', header: 'NS (D)', align: 'right', isNumeric: true },
      { key: 'ns_credit', header: 'NS (K)', align: 'right', isNumeric: true },
      { key: 'adj_debit', header: 'Peny. (D)', align: 'right', isNumeric: true },
      { key: 'adj_credit', header: 'Peny. (K)', align: 'right', isNumeric: true },
      { key: 'nsd_debit', header: 'NSD (D)', align: 'right', isNumeric: true },
      { key: 'nsd_credit', header: 'NSD (K)', align: 'right', isNumeric: true },
      { key: 'income_debit', header: 'L/R (D)', align: 'right', isNumeric: true },
      { key: 'income_credit', header: 'L/R (K)', align: 'right', isNumeric: true },
      { key: 'balance_debit', header: 'Neraca (D)', align: 'right', isNumeric: true },
      { key: 'balance_credit', header: 'Neraca (K)', align: 'right', isNumeric: true },
    ];

    return (
      <Card
        title="Neraca Lajur Standar 10 Kolom"
        subtitle="Neraca Saldo · Penyesuaian · NS Disesuaikan · Laba Rugi · Posisi Keuangan"
        actions={
          <div className="flex items-center gap-2">
            <Badge variant={data?.is_balanced ? 'primary' : 'danger'}>
              {data?.is_balanced ? '10 Kolom Konsisten' : 'Periksa Selisih'}
            </Badge>
            <ExportMenu
              moduleId="accounting"
              pagePath="/accounting/worksheet"
              title="Neraca Lajur Standar 10 Kolom"
              subtitle="Neraca Saldo · Penyesuaian · NS Disesuaikan · Laba Rugi · Posisi Keuangan"
              filenameBase="neraca-lajur-10-kolom"
              columns={exportCols}
              rows={data?.rows || []}
              footerRow={{
                code: '',
                name: 'JUMLAH',
                ...totals,
              }}
            />
          </div>
        }
      >
        <ResponsiveDataTable
          columns={columns}
          rows={data?.rows || []}
          rowKey="coa_id"
          footerRow={{
            name: 'JUMLAH',
            ns_debit: formatCurrencyIDR(totals.ns_debit || 0),
            ns_credit: formatCurrencyIDR(totals.ns_credit || 0),
            adj_debit: formatCurrencyIDR(totals.adj_debit || 0),
            adj_credit: formatCurrencyIDR(totals.adj_credit || 0),
            nsd_debit: formatCurrencyIDR(totals.nsd_debit || 0),
            nsd_credit: formatCurrencyIDR(totals.nsd_credit || 0),
            income_debit: formatCurrencyIDR(totals.income_debit || 0),
            income_credit: formatCurrencyIDR(totals.income_credit || 0),
            balance_debit: formatCurrencyIDR(totals.balance_debit || 0),
            balance_credit: formatCurrencyIDR(totals.balance_credit || 0),
          }}
        />
      </Card>
    );
  }

  // Laporan Keuangan Terpisah (Laba Rugi, Posisi Keuangan / Neraca, Arus Kas)
  const { incomeStatement, balanceSheet, cashFlow } = data || {};

  const accountExportCols = [
    { key: 'code', header: 'Kode Akun', widthWeight: 1 },
    { key: 'name', header: 'Nama Akun', widthWeight: 2.5 },
    { key: 'ending_balance', header: 'Saldo Akhir', align: 'right', isNumeric: true, widthWeight: 1.5 },
  ];

  const summaryComponentCols = [
    { key: 'item', header: 'Komponen Ringkasan', widthWeight: 3 },
    { key: 'amount', header: 'Nominal (IDR)', align: 'right', isNumeric: true, widthWeight: 1.8 },
  ];

  // 1) Sections khusus Laporan Laba Rugi saja
  const incomeStatementSections = [
    {
      title: 'Pendapatan (Revenues)',
      columns: accountExportCols,
      rows: incomeStatement?.revenues || [],
      footerRow: {
        code: '',
        name: 'TOTAL PENDAPATAN',
        ending_balance: incomeStatement?.total_revenue || '0.00',
      },
    },
    {
      title: 'Beban Operasional (Expenses)',
      columns: accountExportCols,
      rows: incomeStatement?.expenses || [],
      footerRow: {
        code: '',
        name: 'TOTAL BEBAN',
        ending_balance: incomeStatement?.total_expense || '0.00',
      },
    },
    {
      title: 'Ringkasan Laba Rugi',
      columns: summaryComponentCols,
      rows: [
        { item: 'Total Pendapatan', amount: incomeStatement?.total_revenue || '0.00' },
        { item: 'Total Beban', amount: incomeStatement?.total_expense || '0.00' },
      ],
      footerRow: {
        item: 'SURPLUS / LABA BERSIH PERIODE BERJALAN',
        amount: incomeStatement?.net_income || '0.00',
      },
    },
  ];

  // 2) Sections khusus Laporan Posisi Keuangan (Neraca) saja
  const balanceSheetSections = [
    {
      title: 'Aset (Assets)',
      columns: accountExportCols,
      rows: balanceSheet?.assets || [],
      footerRow: {
        code: '',
        name: 'TOTAL ASET',
        ending_balance: balanceSheet?.total_assets || '0.00',
      },
    },
    {
      title: 'Liabilitas / Kewajiban (Liabilities)',
      columns: accountExportCols,
      rows: balanceSheet?.liabilities || [],
      footerRow: {
        code: '',
        name: 'TOTAL LIABILITAS',
        ending_balance: balanceSheet?.total_liabilities || '0.00',
      },
    },
    {
      title: 'Ekuitas (Equities & Surplus Berjalan)',
      columns: accountExportCols,
      rows: [
        ...(balanceSheet?.equities || []),
        {
          code: 'LABA',
          name: 'Surplus / Laba Bersih Periode Berjalan',
          ending_balance: balanceSheet?.current_earnings || incomeStatement?.net_income || '0.00',
        },
      ],
      footerRow: {
        code: '',
        name: 'TOTAL LIABILITAS & EKUITAS',
        ending_balance: balanceSheet?.total_liabilities_and_equity || '0.00',
      },
    },
  ];

  // 3) Sections khusus Laporan Arus Kas saja
  const cashFlowSections = [
    {
      title: 'Mutasi Kas & Setara Kas',
      columns: summaryComponentCols,
      rows: [
        { item: 'Arus Kas Masuk (Cash Inflow)', amount: cashFlow?.cash_inflow || '0.00' },
        { item: 'Arus Kas Keluar (Cash Outflow)', amount: cashFlow?.cash_outflow || '0.00' },
      ],
      footerRow: {
        item: 'KENAIKAN / SALDO KAS AKHIR',
        amount: cashFlow?.net_cash_change || '0.00',
      },
    },
  ];

  const accountLineColumns = [
    { key: 'code', header: 'Kode' },
    { key: 'name', header: 'Nama Akun' },
    {
      key: 'ending_balance',
      header: 'Saldo Akhir',
      align: 'right',
      render: (r) => formatCurrencyIDR(r.ending_balance),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <ExportMenu
          moduleId="accounting"
          pagePath="/accounting/reports"
          title="Laporan Laba Rugi (Income Statement)"
          subtitle="Disusun berdasarkan Neraca Saldo Setelah Penyesuaian"
          filenameBase="laporan-laba-rugi"
          label="Cetak Laba Rugi"
          sections={incomeStatementSections}
        />
        <ExportMenu
          moduleId="accounting"
          pagePath="/accounting/reports"
          title="Laporan Posisi Keuangan / Neraca (Balance Sheet)"
          subtitle="Persamaan Akuntansi: Aset = Liabilitas + Ekuitas + Laba Berjalan"
          filenameBase="laporan-posisi-keuangan"
          label="Cetak Posisi Keuangan"
          sections={balanceSheetSections}
        />
        <ExportMenu
          moduleId="accounting"
          pagePath="/accounting/reports"
          title="Laporan Arus Kas (Cash Flow Statement)"
          subtitle="Mutasi Kas & Setara Kas pada Akun Metode Pembayaran COA"
          filenameBase="laporan-arus-kas"
          label="Cetak Arus Kas"
          sections={cashFlowSections}
        />
      </div>

      <Card
        title="1. Laporan Laba Rugi (Income Statement)"
        subtitle="Disusun berdasarkan Neraca Saldo Setelah Penyesuaian"
        actions={
          <ExportMenu
            moduleId="accounting"
            pagePath="/accounting/reports"
            title="Laporan Laba Rugi (Income Statement)"
            subtitle="Disusun berdasarkan Neraca Saldo Setelah Penyesuaian"
            filenameBase="laporan-laba-rugi"
            label="Cetak Laba Rugi"
            sections={incomeStatementSections}
          />
        }
      >
        <div className="space-y-4">
          <ResponsiveDataTable
            columns={accountLineColumns}
            rows={[...(incomeStatement?.revenues || []), ...(incomeStatement?.expenses || [])]}
            rowKey="coa_id"
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
            <div className="rounded-md border border-border-subtle bg-surface-muted p-3">
              <p className="text-text-muted">Total Pendapatan</p>
              <p className="mt-1 font-mono text-base font-semibold text-text-primary">
                {formatCurrencyIDR(incomeStatement?.total_revenue || 0)}
              </p>
            </div>
            <div className="rounded-md border border-border-subtle bg-surface-muted p-3">
              <p className="text-text-muted">Total Beban</p>
              <p className="mt-1 font-mono text-base font-semibold text-text-primary">
                {formatCurrencyIDR(incomeStatement?.total_expense || 0)}
              </p>
            </div>
            <div className="rounded-md border border-border-strong bg-surface p-3">
              <p className="text-text-secondary font-medium">Surplus / Laba Bersih</p>
              <p className="mt-1 font-mono text-base font-semibold text-text-primary">
                {formatCurrencyIDR(incomeStatement?.net_income || 0)}
              </p>
            </div>
          </div>
        </div>
      </Card>

      <Card
        title="2. Laporan Posisi Keuangan / Neraca (Balance Sheet)"
        subtitle="Persamaan akuntansi: Aset = Liabilitas + Ekuitas + Laba Berjalan"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={balanceSheet?.is_balanced ? 'primary' : 'danger'}>
              {balanceSheet?.is_balanced ? 'Neraca Seimbang' : 'Selisih'}
            </Badge>
            <ExportMenu
              moduleId="accounting"
              pagePath="/accounting/reports"
              title="Laporan Posisi Keuangan / Neraca (Balance Sheet)"
              subtitle="Persamaan Akuntansi: Aset = Liabilitas + Ekuitas + Laba Berjalan"
              filenameBase="laporan-posisi-keuangan"
              label="Cetak Posisi Keuangan"
              sections={balanceSheetSections}
            />
          </div>
        }
      >
        <div className="space-y-4">
          <ResponsiveDataTable
            columns={accountLineColumns}
            rows={[
              ...(balanceSheet?.assets || []),
              ...(balanceSheet?.liabilities || []),
              ...(balanceSheet?.equities || []),
            ]}
            rowKey="coa_id"
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
            <div className="rounded-md border border-border-subtle bg-surface-muted p-3">
              <p className="text-text-muted">Total Aset</p>
              <p className="mt-1 font-mono text-base font-semibold text-text-primary">
                {formatCurrencyIDR(balanceSheet?.total_assets || 0)}
              </p>
            </div>
            <div className="rounded-md border border-border-subtle bg-surface-muted p-3">
              <p className="text-text-muted">Total Liabilitas & Ekuitas</p>
              <p className="mt-1 font-mono text-base font-semibold text-text-primary">
                {formatCurrencyIDR(balanceSheet?.total_liabilities_and_equity || 0)}
              </p>
            </div>
          </div>
        </div>
      </Card>

      <Card
        title="3. Laporan Arus Kas (Cash Flow Statement)"
        subtitle="Mutasi kas & setara kas pada seluruh akun metode pembayaran COA"
        actions={
          <ExportMenu
            moduleId="accounting"
            pagePath="/accounting/reports"
            title="Laporan Arus Kas (Cash Flow Statement)"
            subtitle="Mutasi Kas & Setara Kas pada Akun Metode Pembayaran COA"
            filenameBase="laporan-arus-kas"
            label="Cetak Arus Kas"
            sections={cashFlowSections}
          />
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
          <div className="rounded-md border border-border-subtle bg-surface-muted p-3">
            <p className="text-text-muted">Arus Kas Masuk</p>
            <p className="mt-1 font-mono text-base font-semibold text-text-primary">
              {formatCurrencyIDR(cashFlow?.cash_inflow || 0)}
            </p>
          </div>
          <div className="rounded-md border border-border-subtle bg-surface-muted p-3">
            <p className="text-text-muted">Arus Kas Keluar</p>
            <p className="mt-1 font-mono text-base font-semibold text-text-primary">
              {formatCurrencyIDR(cashFlow?.cash_outflow || 0)}
            </p>
          </div>
          <div className="rounded-md border border-border-strong bg-surface p-3">
            <p className="text-text-secondary font-medium">Saldo Kas Akhir</p>
            <p className="mt-1 font-mono text-base font-semibold text-text-primary">
              {formatCurrencyIDR(cashFlow?.net_cash_change || 0)}
            </p>
          </div>
        </div>
      </Card>
    </div>
  );
}
