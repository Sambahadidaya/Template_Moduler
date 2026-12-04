'use client';

import Link from 'next/link';
import { Card } from '@ui/Card';
import { Badge } from '@ui/Badge';
import { Chart } from '@ui/Chart';
import { Icon } from '@ui/Icon';

export function SettingHubView({
  brand,
  activeModules = [],
  totalModules = 0,
  moduleStats = [],
  adminCount = 0,
  superadminCount = 0,
  templateCount = 0,
}) {
  const resolvedTotalModules = totalModules || moduleStats.length || activeModules.length;
  const chartLabels = moduleStats.map((m) => m.label);
  const chartAuditData = moduleStats.map((m) => Number(m.auditCount || 0));
  const chartRouteData = moduleStats.map((m) => Number(m.routeCount || 0));

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <p className="text-xs text-text-muted">Modul Aktif</p>
          <p className="mt-1 text-xl font-semibold text-text-primary">
            {activeModules.length} / {resolvedTotalModules}
          </p>
          <div className="mt-2">
            <Badge variant="primary">Aktif</Badge>
          </div>
        </Card>
        <Card>
          <p className="text-xs text-text-muted">Akun Admin</p>
          <p className="mt-1 text-xl font-semibold text-text-primary">{adminCount}</p>
          <p className="mt-2 text-xs text-text-muted">{superadminCount} Superadmin</p>
        </Card>
        <Card>
          <p className="text-xs text-text-muted">Template Dokumen</p>
          <p className="mt-1 text-xl font-semibold text-text-primary">{templateCount}</p>
          <p className="mt-2 text-xs text-text-muted">Kwitansi & Invoice</p>
        </Card>
        <Card>
          <p className="text-xs text-text-muted">Produk</p>
          <p className="mt-1 text-base font-semibold text-text-primary truncate">{brand?.appName}</p>
          <p className="mt-2 text-xs text-text-muted">v{brand?.version || '1.0.0'}</p>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card
          title="Rute & Log Audit per Modul"
          className="lg:col-span-8"
        >
          <Chart
            type="bar"
            height={230}
            labels={chartLabels}
            series={[
              {
                label: 'Log Audit',
                data: chartAuditData,
              },
              { label: 'Rute ACL', data: chartRouteData },
            ]}
          />
        </Card>

        <Card
          title="Komposisi Akun"
          className="lg:col-span-4"
        >
          <Chart
            type="doughnut"
            height={230}
            labels={['Superadmin', 'Admin RBAC']}
            series={[
              {
                label: 'Akun',
                data: [superadminCount, Math.max(0, adminCount - superadminCount)],
              },
            ]}
          />
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[
          { href: '/setting/modules', icon: 'Layers', title: 'Modul & Mode Akuntansi', desc: 'Aktivasi modul & strategi posting' },
          { href: '/setting/admins', icon: 'ShieldCheck', title: 'Akun Admin & RBAC', desc: 'Username, Email, hapus akun & ACL' },
          { href: '/finance/design-kwt-inv', icon: 'LayoutTemplate', title: 'Desain Kwitansi & Invoice', desc: 'Dipindahkan ke Modul Finance (font, gambar, QR, barcode)' },
          { href: '/setting/sequences', icon: 'Hash', title: 'Penomoran & Reset Sequence', desc: 'Reset atau custom nomor TRX, JRN, KWT, REG' },
          { href: '/setting/audit', icon: 'FileClock', title: 'Audit Log & Retensi', desc: 'Pantau, format & auto-delete terjadwal' },
          { href: '/setting/notifications', icon: 'Bell', title: 'Notifikasi & Webhook GAS', desc: 'Kirim Gmail realtime & rekap otomatis' },
        ].map((item) => (
          <Link key={item.href} href={item.href} className="block">
            <Card className="h-full hover:border-border-strong transition-colors">
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded border border-border-subtle bg-surface-muted text-text-primary">
                  <Icon name={item.icon} size={16} />
                </span>
                <div>
                  <h3 className="text-xs font-semibold text-text-primary">{item.title}</h3>
                  <p className="text-[11px] text-text-muted">{item.desc}</p>
                </div>
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
