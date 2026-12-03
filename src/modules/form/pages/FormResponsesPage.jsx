import Link from 'next/link';
import { Card } from '@ui/Card';
import { Button } from '@ui/Button';
import { Icon } from '@ui/Icon';
import { requirePagePermission } from '@security/rbac-guard';
import {
  listPublishedAndDraftForms,
  listResponsesForForm,
} from '@modules/form/services/slug.service';
import { FormResponsesWorkspace } from '@modules/form/components/FormResponsesWorkspace';

export default async function FormResponsesPage({ params }) {
  const { id } = await params;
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

  const [responses, allForms] = await Promise.all([
    listResponsesForForm(id),
    listPublishedAndDraftForms(),
  ]);

  const selectedForm = id === 'all' ? null : allForms.find((f) => f.id === id) || null;
  const isSelectedStandard = selectedForm?.form_type === 'standard';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-text-primary">
            {selectedForm
              ? `Responden & Analitik: ${selectedForm.title}`
              : 'Seluruh Data Responden & Bukti Pembayaran'}
          </h1>
          <p className="text-xs text-text-muted">
            {selectedForm
              ? isSelectedStandard
                ? 'Lihat tabel jawaban responden serta grafik rekap analitik otomatis dari setiap pertanyaan (Formulir Biasa)'
                : 'Lihat tabel pendaftaran, bukti transfer, serta grafik rekap analitik otomatis dari setiap pertanyaan'
              : 'Filter berdasarkan formulir untuk masuk ke rekap analitik spesifik atau verifikasi bukti pembayaran'}
          </p>
        </div>
        {!isSelectedStandard && (
          <div className="flex items-center gap-2">
            <Link href="/finance/pending">
              <Button size="sm">
                <Icon name="ClipboardCheck" size={14} />
                <span>Antrean Verifikasi</span>
              </Button>
            </Link>
          </div>
        )}
      </div>

      <FormResponsesWorkspace
        currentFormId={id}
        selectedForm={selectedForm}
        allForms={allForms}
        initialResponses={responses}
      />
    </div>
  );
}
