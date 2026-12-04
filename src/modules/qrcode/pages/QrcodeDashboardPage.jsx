import Link from 'next/link';
import { Card } from '@ui/Card';
import { Button } from '@ui/Button';
import { Badge } from '@ui/Badge';
import { Chart } from '@ui/Chart';
import { Icon } from '@ui/Icon';
import { ExportMenu } from '@ui/ExportMenu';
import { DashboardRefreshBar } from '@/components/feedback/DashboardRefreshBar';
import { requirePagePermission } from '@security/rbac-guard';
import { formatDateShort } from '@/lib/date';
import { getQrcodeDashboardData } from '@modules/qrcode/services/qrcode.service';

export default async function QrcodeDashboardPage() {
  const guard = await requirePagePermission({
    moduleId: 'qrcode',
    pagePath: '/qrcode',
    action: 'read',
  });

  if (!guard.authorized) {
    return (
      <Card title="Akses Terbatas">
        <p className="text-xs text-danger">{guard.reason}</p>
      </Card>
    );
  }

  const data = await getQrcodeDashboardData();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-text-primary">Dashboard QR Code</h1>
          <p className="text-xs text-text-muted">
            Ringkasan pembuatan QR Code dinamis (mv_qrcode_dashboard), komposisi konten, dan template desain aktif
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ExportMenu
            moduleId="qrcode"
            pagePath="/qrcode"
            title="Riwayat Data QR Code"
            filenameBase="riwayat-qrcode"
            columns={[
              { key: 'qr_code_no', header: 'No', align: 'right', isNumeric: true, widthWeight: 0.7 },
              { key: 'qr_name', header: 'Nama QR', widthWeight: 1.8 },
              { key: 'qr_content', header: 'Isi QR', widthWeight: 2.6 },
              { key: 'content_type', header: 'Tipe', widthWeight: 0.8 },
              { key: 'created_at', header: 'Tanggal Buat', widthWeight: 1.4 },
            ]}
            rows={data.allQrCodes}
          />
          <Link href="/qrcode/design">
            <Button variant="secondary" size="sm">
              <Icon name="Palette" size={14} />
              <span>Desain QR Code</span>
            </Button>
          </Link>
          <Link href="/qrcode/create">
            <Button size="sm">
              <Icon name="Plus" size={14} />
              <span>Buat QR Code</span>
            </Button>
          </Link>
        </div>
      </div>

      <DashboardRefreshBar
        viewName="mv_qrcode_dashboard"
        initialRefreshedAt={data.lastRefreshedAt}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs text-text-muted">Total QR Code</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-text-primary">
                {data.totalQrCount}
              </p>
              <p className="mt-1 text-[11px] text-text-secondary">
                Dirender dinamis tanpa simpan file gambar
              </p>
            </div>
            <div className="rounded-md border border-border-subtle bg-surface-muted p-2 text-accent">
              <Icon name="QrCode" size={18} />
            </div>
          </div>
        </Card>

        <Card>
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs text-text-muted">Dibuat Bulan Ini</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-text-primary">
                {data.thisMonthCount}
              </p>
              <p className="mt-1 text-[11px] text-text-secondary">
                Aktivitas pembuatan periode berjalan
              </p>
            </div>
            <div className="rounded-md border border-border-subtle bg-surface-muted p-2 text-accent">
              <Icon name="Calendar" size={18} />
            </div>
          </div>
        </Card>

        <Card>
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs text-text-muted">Tipe Link / URL</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-text-primary">
                {data.urlCount}
              </p>
              <p className="mt-1 text-[11px] text-text-secondary">
                Teks bebas: {data.textCount} QR
              </p>
            </div>
            <div className="rounded-md border border-border-subtle bg-surface-muted p-2 text-accent">
              <Icon name="ExternalLink" size={18} />
            </div>
          </div>
        </Card>

        <Card>
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs text-text-muted">Template Desain QR</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-text-primary">
                {data.templatesCount}
              </p>
              <p className="mt-1 truncate text-[11px] text-text-secondary">
                Default: {data.defaultTemplate?.name || 'Standar Korporat'}
              </p>
            </div>
            <div className="rounded-md border border-border-subtle bg-surface-muted p-2 text-accent">
              <Icon name="Palette" size={18} />
            </div>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card
          title="Tren Pembuatan QR Code per Bulan"
          subtitle="Perbandingan QR Link/URL dan Teks berdasarkan periode bulanan"
          className="lg:col-span-8"
        >
          <Chart
            type="bar"
            height={240}
            labels={data.monthlySeries.map((m) => m.period_ym)}
            series={[
              {
                label: 'Link / URL',
                data: data.monthlySeries.map((m) => Number(m.url_qr_count ?? 0)),
              },
              {
                label: 'Teks Bebas',
                data: data.monthlySeries.map((m) => Number(m.text_qr_count ?? 0)),
              },
            ]}
          />
        </Card>

        <Card
          title="Komposisi Jenis Isi QR"
          subtitle="Distribusi konten URL dibanding teks biasa"
          className="lg:col-span-4"
        >
          <Chart
            type="doughnut"
            height={240}
            labels={['Link / URL', 'Teks Bebas']}
            series={[
              {
                label: 'Jumlah QR',
                data: [data.urlCount, data.textCount],
              },
            ]}
          />
        </Card>
      </div>

      <Card
        title="QR Code Terbaru"
        subtitle="Daftar ringkas data QR yang terakhir dibuat"
        action={
          <Link href="/qrcode/create">
            <Button variant="secondary" size="sm">
              <span>Kelola Semua QR</span>
              <Icon name="ArrowRight" size={14} />
            </Button>
          </Link>
        }
      >
        {data.recentQrCodes.length === 0 ? (
          <div className="rounded-md border border-dashed border-border-strong bg-surface-muted px-4 py-7 text-center text-xs text-text-muted">
            Belum ada QR Code tersimpan. Klik tombol &quot;Buat QR Code&quot; untuk mulai membuat.
          </div>
        ) : (
          <div className="divide-y divide-border-subtle">
            {data.recentQrCodes.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-xs"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="inline-flex h-7 min-w-9 items-center justify-center rounded border border-border-subtle bg-surface-muted px-2 font-mono font-semibold text-text-primary">
                    #{item.qr_code_no}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-text-primary">{item.qr_name}</p>
                    <p className="truncate font-mono text-[11px] text-text-muted">
                      {item.qr_content}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={item.content_type === 'url' ? 'info' : 'neutral'}>
                    {item.content_type === 'url' ? 'URL' : 'Teks'}
                  </Badge>
                  <span className="text-[11px] text-text-muted">
                    {formatDateShort(item.created_at)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
