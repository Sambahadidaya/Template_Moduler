import { notFound } from 'next/navigation';
import { Card } from '@ui/Card';
import { Badge } from '@ui/Badge';
import { Icon } from '@ui/Icon';
import { resolvePublicFormBySlug } from '@modules/form/services/slug.service';
import { PublicFormRenderer } from '@modules/form/components/PublicFormRenderer';

export default async function PublicFormPage({ params }) {
  const { slug } = await params;
  const form = await resolvePublicFormBySlug(slug, { includeInactive: true });

  if (!form) {
    notFound();
  }

  if (!form.is_published) {
    return (
      <Card className="text-center py-8">
        <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full border border-border-strong bg-surface-muted text-text-secondary">
          <Icon name="Lock" size={20} />
        </div>
        <Badge variant="neutral">Formulir Ditutup</Badge>
        <h1 className="mt-3 text-lg font-bold text-text-primary">{form.title}</h1>
        <p className="mx-auto mt-1.5 max-w-md text-xs text-text-muted leading-relaxed">
          Formulir ini sedang dinonaktifkan oleh penyelenggara dan untuk sementara tidak menerima pengisian baru.
        </p>
      </Card>
    );
  }

  return <PublicFormRenderer form={form} slug={slug} />;
}
