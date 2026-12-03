'use client';

import Link from 'next/link';
import { Card } from '@ui/Card';
import { Badge } from '@ui/Badge';
import { Chart } from '@ui/Chart';
import { DashboardRefreshBar } from '@/components/feedback/DashboardRefreshBar';
import { formatCurrencyIDR } from '@/lib/currency';

export function AccountingHubView({
  snapshot,
  lastRefreshedAt,
}) {
  const {
    reports,
    generalEntries = [],
    adjustingEntries = [],
    correctingEntries = [],
    trialBalance,
  } = snapshot || {};

  const totalAssetsNum = Number(reports?.balanceSheet?.total_assets || 0);
  const totalLiabilitiesNum = Number(reports?.balanceSheet?.total_liabilities || 0);
  const totalEquityNum = Number(reports?.balanceSheet?.total_equities || 0);
  const totalRevenueNum = Number(reports?.incomeStatement?.total_revenue || 0);
  const totalExpenseNum = Number(reports?.incomeStatement?.total_expense || 0);

  return (
    <div className="space-y-5">
      <DashboardRefreshBar
        viewName="mv_accounting_summary"
        initialRefreshedAt={lastRefreshedAt}
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <p className="text-xs text-text-muted">Total Aset</p>
          <p className="mt-1 font-mono text-lg font-semibold text-text-primary">
            {formatCurrencyIDR(reports?.balanceSheet?.total_assets || 0)}
          </p>
          <div className="mt-2">
            <Badge variant={trialBalance?.is_balanced ? 'primary' : 'danger'}>
              {trialBalance?.is_balanced ? 'Neraca Seimbang' : 'Selisih'}
            </Badge>
          </div>
        </Card>
        <Card>
          <p className="text-xs text-text-muted">Surplus / Laba Bersih</p>
          <p className="mt-1 font-mono text-lg font-semibold text-text-primary">
            {formatCurrencyIDR(reports?.incomeStatement?.net_income || 0)}
          </p>
          <p className="mt-2 text-xs text-text-muted">Setelah Penyesuaian</p>
        </Card>
        <Card>
          <p className="text-xs text-text-muted">Jurnal Umum & Penyesuaian</p>
          <p className="mt-1 font-mono text-lg font-semibold text-text-primary">
            {generalEntries.length} JRN · {adjustingEntries.length} AJE
          </p>
          <p className="mt-2 text-xs text-text-muted">Terpisah sesuai siklus</p>
        </Card>
        <Card>
          <p className="text-xs text-text-muted">Jurnal Koreksi</p>
          <p className="mt-1 font-mono text-lg font-semibold text-text-primary">
            {correctingEntries.length} COR
          </p>
          <p className="mt-2 text-xs text-text-muted">Audit immutable</p>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card
          title="Saldo Kelompok Akun (COA)"
          className="lg:col-span-8"
        >
          <Chart
            type="bar"
            height={240}
            valuePrefix="Rp "
            labels={['Aset', 'Liabilitas', 'Ekuitas', 'Pendapatan', 'Beban']}
            series={[
              {
                label: 'Saldo (IDR)',
                data: [
                  totalAssetsNum,
                  totalLiabilitiesNum,
                  totalEquityNum,
                  totalRevenueNum,
                  totalExpenseNum,
                ],
              },
            ]}
          />
        </Card>

        <Card
          title="Pendapatan vs Beban"
          className="lg:col-span-4"
        >
          <Chart
            type="doughnut"
            height={240}
            valuePrefix="Rp "
            labels={['Pendapatan', 'Beban']}
            series={[
              {
                label: 'Nominal',
                data: [Math.max(0, totalRevenueNum), Math.max(0, totalExpenseNum)],
              },
            ]}
          />
        </Card>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {[
          { href: '/accounting/coa', label: 'Bagan Akun (COA)' },
          { href: '/accounting/journal', label: 'Jurnal Umum' },
          { href: '/accounting/adjusting', label: 'Jurnal Penyesuaian' },
          { href: '/accounting/correction', label: 'Jurnal Koreksi' },
          { href: '/accounting/ledger', label: 'Buku Besar' },
          { href: '/accounting/trial-balance', label: 'Neraca Saldo' },
          { href: '/accounting/worksheet', label: 'Neraca Lajur (10 Kolom)' },
          { href: '/accounting/reports', label: 'Laporan Keuangan' },
        ].map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="rounded-md border border-border-subtle bg-surface px-3 py-2.5 text-center text-xs font-medium text-text-primary hover:bg-surface-muted transition-colors"
          >
            {link.label}
          </Link>
        ))}
      </div>
    </div>
  );
}
