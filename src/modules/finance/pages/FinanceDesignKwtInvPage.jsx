import Link from 'next/link';
import { Card } from '@ui/Card';
import { Button } from '@ui/Button';
import { Icon } from '@ui/Icon';
import { requirePagePermission } from '@security/rbac-guard';
import { getActivePrintTemplateAction } from '@modules/finance/actions/template-layout.action';
import { TemplateCanvasEditor } from '@modules/finance/components/TemplateCanvasEditor';
import { listQrDesignTemplates } from '@modules/qrcode/services/qrcode.service';

export default async function FinanceDesignKwtInvPage() {
  const guard = await requirePagePermission({
    moduleId: 'finance',
    pagePath: '/finance/design-kwt-inv',
    action: 'read',
  });

  if (!guard.authorized) {
    return (
      <Card title="Akses Terbatas">
        <p className="text-xs text-danger">{guard.reason}</p>
      </Card>
    );
  }

  const [savedTemplate, qrDesignTemplates] = await Promise.all([
    getActivePrintTemplateAction('kwitansi'),
    listQrDesignTemplates(),
  ]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-text-primary">Desain Kwitansi & Invoice</h1>
          <p className="text-xs text-text-muted">
            Atur ukuran kertas, tipografi font, gambar/logo, teks dinamis, QR Code fleksibel, Barcode Code128, dan latar belakang dokumen
          </p>
        </div>
        <Link href="/finance/documents">
          <Button variant="secondary" size="sm">
            <Icon name="Receipt" size={14} />
            <span>Pusat Cetak Kwitansi & Invoice</span>
          </Button>
        </Link>
      </div>

      <TemplateCanvasEditor
        initialTemplate={savedTemplate}
        qrDesignTemplates={qrDesignTemplates}
      />
    </div>
  );
}
