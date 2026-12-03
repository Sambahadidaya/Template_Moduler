import Link from 'next/link';
import { Card } from '@ui/Card';
import { Badge } from '@ui/Badge';
import { Button } from '@ui/Button';
import { Icon } from '@ui/Icon';
import { resolvePublicFormBySlug } from '@modules/form/services/slug.service';

export default async function PublicFormSuccessPage({ params }) {
  const { slug } = await params;
  const form = await resolvePublicFormBySlug(slug, { includeInactive: true });
  const isStandardForm = form?.form_type === 'standard';

  return (
    <Card className="text-center">
      <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-md border border-border-subtle bg-surface-muted text-text-primary">
        <Icon name="CheckCircle2" size={20} />
      </div>
      <Badge variant={isStandardForm ? 'primary' : 'warning'}>
        {isStandardForm ? 'Terkirim' : 'Menunggu Verifikasi'}
      </Badge>
      <h1 className="mt-3 text-base font-semibold text-text-primary">
        {isStandardForm
          ? 'Jawaban Formulir Berhasil Direkam'
          : 'Pendaftaran Formulir Berhasil Diterima'}
      </h1>
      <p className="mt-1 text-xs text-text-secondary leading-relaxed">
        {isStandardForm
          ? 'Terima kasih, data isian formulir Anda telah berhasil kami terima dan tersimpan dengan aman.'
          : 'Terima kasih, data isian formulir Anda telah kami terima dengan aman dan sedang dalam proses verifikasi oleh tim terkait.'}
      </p>
      <div className="mt-4 flex justify-center">
        <Link href={`/f/${slug}`}>
          <Button variant="secondary" size="sm">
            <Icon name="ArrowLeft" size={14} />
            <span>Kembali ke Formulir</span>
          </Button>
        </Link>
      </div>
    </Card>
  );
}
