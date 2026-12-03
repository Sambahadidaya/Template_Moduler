import Link from 'next/link';
import { Card } from '@ui/Card';
import { Badge } from '@ui/Badge';
import { Chart } from '@ui/Chart';
import { Icon } from '@ui/Icon';
import { DashboardRefreshBar } from '@/components/feedback/DashboardRefreshBar';
import { formatCurrencyIDR } from '@/lib/currency';
import { getExecutiveDashboardDataAction } from '@/actions/dashboard-mv.action';

export default async function ExecutiveDashboardPage() {
  const {
    financeSummary,
    accountingSnapshot,
    publishedFormsCount,
    forms,
    lastRefreshedAt,
  } = await getExecutiveDashboardDataAction();

  const monthlySeries = financeSummary?.monthlySeries || [];
  const netIncome = accountingSnapshot?.reports?.incomeStatement?.net_income || '0.00';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-text-primary">Dashboard Eksekutif</h1>
          <p className="text-xs text-text-muted">
            Ringkasan konsolidasi Keuangan, Akuntansi, dan Formulir Publik
          </p>
        </div>
        <Badge variant="primary">Konsolidasi</Badge>
      </div>

      <DashboardRefreshBar
        viewName="mv_finance_dashboard"
        initialRefreshedAt={lastRefreshedAt}
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <p className="text-xs text-text-muted">Arus Kas Bersih</p>
          <p className="mt-1 font-mono text-lg font-semibold text-text-primary">
            {formatCurrencyIDR(financeSummary?.netCash || 0)}
          </p>
          <Link href="/finance" className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">
            <span>Modul Finance</span>
            <Icon name="ArrowRight" size={12} />
          </Link>
        </Card>

        <Card>
          <p className="text-xs text-text-muted">Surplus / Laba Akuntansi</p>
          <p className="mt-1 font-mono text-lg font-semibold text-text-primary">
            {formatCurrencyIDR(netIncome)}
          </p>
          <Link href="/accounting/reports" className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">
            <span>Laporan Keuangan</span>
            <Icon name="ArrowRight" size={12} />
          </Link>
        </Card>

        <Card>
          <p className="text-xs text-text-muted">Antrean Verifikasi</p>
          <p className="mt-1 font-mono text-lg font-semibold text-text-primary">
            {financeSummary?.pendingCount || 0} Responden
          </p>
          <Link href="/finance/pending" className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">
            <span>Verifikasi</span>
            <Icon name="ArrowRight" size={12} />
          </Link>
        </Card>

        <Card>
          <p className="text-xs text-text-muted">Formulir Aktif</p>
          <p className="mt-1 font-mono text-lg font-semibold text-text-primary">{publishedFormsCount}</p>
          <Link href="/form" className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">
            <span>Kelola Formulir</span>
            <Icon name="ArrowRight" size={12} />
          </Link>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card
          title="Tren Arus Kas Bulanan"
          className="lg:col-span-8"
        >
          <Chart
            type="line"
            height={250}
            valuePrefix="Rp "
            labels={monthlySeries.map((m) => m.period)}
            series={[
              { label: 'Cash In', data: monthlySeries.map((m) => m.cashIn) },
              { label: 'Cash Out', data: monthlySeries.map((m) => m.cashOut) },
            ]}
          />
        </Card>

        <Card
          title="Status Verifikasi Formulir"
          className="lg:col-span-4"
        >
          <Chart
            type="doughnut"
            height={250}
            labels={['Terverifikasi', 'Pending']}
            series={[
              {
                label: 'Responden',
                data: [
                  forms.reduce((acc, f) => acc + Number(f.valid_count ?? 0), 0),
                  Math.max(0, Number(financeSummary?.pendingCount || 0)),
                ],
              },
            ]}
          />
        </Card>
      </div>
    </div>
  );
}
