'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Card } from '@ui/Card';
import { Badge } from '@ui/Badge';
import { Chart } from '@ui/Chart';
import { Button } from '@ui/Button';
import { Icon } from '@ui/Icon';
import { DashboardRefreshBar } from '@/components/feedback/DashboardRefreshBar';
import { PaymentProofPreviewModal } from '@/components/data-display/PaymentProofPreviewModal';
import { ResponsiveDataTable } from '@/components/data-display/ResponsiveDataTable';
import { formatCurrencyIDR } from '@/lib/currency';
import { formatDateShort } from '@/lib/date';

export function FinanceDashboardView({
  summary,
  lastRefreshedAt,
}) {
  const [proofTx, setProofTx] = useState(null);
  const monthlySeries = summary?.monthlySeries || [];

  const recentColumns = [
    { key: 'transaction_number', header: 'No. Transaksi' },
    { key: 'payer_or_payee', header: 'Pihak Terkait' },
    { key: 'reference_title', header: 'Keperluan' },
    {
      key: 'direction',
      header: 'Arus',
      render: (r) => (
        <Badge variant={r.direction === 'in' ? 'primary' : 'neutral'}>
          {r.direction === 'in' ? 'Cash In' : 'Cash Out'}
        </Badge>
      ),
    },
    {
      key: 'amount',
      header: 'Nominal',
      align: 'right',
      render: (r) => formatCurrencyIDR(r.amount),
    },
    {
      key: 'created_at',
      header: 'Tanggal',
      render: (r) => formatDateShort(r.created_at),
    },
    {
      key: 'proof',
      header: 'Bukti',
      align: 'right',
      render: (r) =>
        r.proof_storage_path ? (
          <Button variant="secondary" size="sm" onClick={() => setProofTx(r)}>
            <Icon name="Image" size={13} />
            <span>Bukti</span>
          </Button>
        ) : (
          <span className="text-xs text-text-muted">-</span>
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <DashboardRefreshBar
        viewName="mv_finance_dashboard"
        initialRefreshedAt={lastRefreshedAt}
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <p className="text-xs text-text-muted">Total Pemasukan</p>
          <p className="mt-1 font-mono text-lg font-semibold text-text-primary">
            {formatCurrencyIDR(summary?.totalCashIn || 0)}
          </p>
          <p className="mt-2 text-xs text-text-muted">Terverifikasi</p>
        </Card>
        <Card>
          <p className="text-xs text-text-muted">Total Pengeluaran</p>
          <p className="mt-1 font-mono text-lg font-semibold text-text-primary">
            {formatCurrencyIDR(summary?.totalCashOut || 0)}
          </p>
          <p className="mt-2 text-xs text-text-muted">Operasional</p>
        </Card>
        <Card>
          <p className="text-xs text-text-muted">Arus Kas Bersih</p>
          <p className="mt-1 font-mono text-lg font-semibold text-text-primary">
            {formatCurrencyIDR(summary?.netCash || 0)}
          </p>
          <div className="mt-2">
            <Badge variant="primary">Saldo Aktif</Badge>
          </div>
        </Card>
        <Card>
          <p className="text-xs text-text-muted">Antrean Verifikasi</p>
          <p className="mt-1 font-mono text-lg font-semibold text-text-primary">
            {summary?.pendingCount || 0} Bukti
          </p>
          <Link
            href="/finance/pending"
            className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
          >
            <span>Periksa</span>
            <Icon name="ArrowRight" size={12} />
          </Link>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card
          title="Pemasukan vs Pengeluaran Bulanan"
          className="lg:col-span-8"
        >
          <Chart
            type="bar"
            height={240}
            valuePrefix="Rp "
            labels={monthlySeries.map((m) => m.period)}
            series={[
              { label: 'Cash In', data: monthlySeries.map((m) => m.cashIn) },
              { label: 'Cash Out', data: monthlySeries.map((m) => m.cashOut) },
            ]}
          />
        </Card>

        <Card
          title="Proporsi Arus Kas"
          className="lg:col-span-4"
        >
          <Chart
            type="doughnut"
            height={240}
            valuePrefix="Rp "
            labels={['Cash In', 'Cash Out']}
            series={[
              {
                label: 'Total',
                data: [
                  Math.max(0, Number(summary?.totalCashIn || 0)),
                  Math.max(0, Number(summary?.totalCashOut || 0)),
                ],
              },
            ]}
          />
        </Card>
      </div>

      <Card
        title="Mutasi Terbaru"
        actions={
          <div className="flex items-center gap-2">
            <Link href="/finance/documents">
              <Button variant="secondary" size="sm">
                <Icon name="Printer" size={13} />
                <span>Kwitansi</span>
              </Button>
            </Link>
            <Link href="/finance/transactions">
              <Button size="sm">
                <Icon name="ArrowRight" size={13} />
                <span>Semua Transaksi</span>
              </Button>
            </Link>
          </div>
        }
      >
        <ResponsiveDataTable
          columns={recentColumns}
          rows={summary?.recentTransactions || []}
        />
      </Card>

      <PaymentProofPreviewModal
        open={Boolean(proofTx)}
        onClose={() => setProofTx(null)}
        storagePath={proofTx?.proof_storage_path || ''}
        title={`Bukti Pembayaran — ${proofTx?.transaction_number || ''}`}
        subtitle={proofTx?.payer_or_payee || ''}
        moduleId="finance"
        pagePath="/finance"
      />
    </div>
  );
}
