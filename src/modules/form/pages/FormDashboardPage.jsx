import Link from 'next/link';
import { Card } from '@ui/Card';
import { Button } from '@ui/Button';
import { Chart } from '@ui/Chart';
import { Icon } from '@ui/Icon';
import { ExportMenu } from '@ui/ExportMenu';
import { DashboardRefreshBar } from '@/components/feedback/DashboardRefreshBar';
import { requirePagePermission } from '@security/rbac-guard';
import { listPublishedAndDraftForms } from '@modules/form/services/slug.service';
import { FormListTable } from '@modules/form/components/FormListTable';

export default async function FormDashboardPage() {
  const guard = await requirePagePermission({
    moduleId: 'form',
    pagePath: '/form',
    action: 'read',
  });

  if (!guard.authorized) {
    return (
      <Card title="Akses Terbatas">
        <p className="text-xs text-danger">{guard.reason}</p>
      </Card>
    );
  }

  const forms = await listPublishedAndDraftForms();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-text-primary">Dashboard Formulir Publik</h1>
          <p className="text-xs text-text-muted">
            Analitik konversi responden (mv_form_analytics) dan pengelolaan tautan pendaftaran
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ExportMenu
            moduleId="form"
            pagePath="/form"
            title="Daftar Formulir Publik"
            filenameBase="daftar-formulir"
            columns={[
              { key: 'title', header: 'Judul Formulir', widthWeight: 2.2 },
              { key: 'short_id', header: 'Kode Slug', widthWeight: 1 },
              { key: 'unit_amount', header: 'Biaya Satuan', align: 'right', isNumeric: true, widthWeight: 1.4 },
            ]}
            rows={forms}
          />
          <Link href="/form/theme">
            <Button variant="secondary" size="sm">
              <Icon name="Palette" size={14} />
              <span>Tema Halaman Publik</span>
            </Button>
          </Link>
          <Link href="/form/builder/new">
            <Button size="sm">
              <Icon name="Plus" size={14} />
              <span>Buat Formulir</span>
            </Button>
          </Link>
        </div>
      </div>

      <DashboardRefreshBar
        viewName="mv_form_analytics"
        initialRefreshedAt={new Date().toISOString()}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card
          title="Jumlah Responden per Formulir"
          subtitle="Perbandingan responden terverifikasi/terkirim vs menunggu verifikasi"
          className="lg:col-span-8"
        >
          <Chart
            type="bar"
            height={240}
            labels={forms.map((f) => f.title.slice(0, 28))}
            series={[
              { label: 'Valid / Terkirim', data: forms.map((f) => Number(f.valid_count ?? 0)) },
              { label: 'Menunggu Verifikasi', data: forms.map((f) => Number(f.pending_count ?? 0)) },
            ]}
          />
        </Card>

        <Card
          title="Komposisi Jenis Formulir"
          subtitle="Perbandingan formulir pembayaran vs formulir biasa"
          className="lg:col-span-4"
        >
          <Chart
            type="doughnut"
            height={240}
            labels={['Formulir Pembayaran', 'Formulir Biasa']}
            series={[
              {
                label: 'Jumlah Formulir',
                data: [
                  forms.filter((f) => f.form_type !== 'standard').length,
                  forms.filter((f) => f.form_type === 'standard').length,
                ],
              },
            ]}
          />
        </Card>
      </div>

      <FormListTable forms={forms} />
    </div>
  );
}
