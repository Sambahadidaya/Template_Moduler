import Link from 'next/link';
import { Card } from '@ui/Card';
import { Button } from '@ui/Button';
import { Icon } from '@ui/Icon';
import { requirePagePermission } from '@security/rbac-guard';
import { getCoaAccounts } from '@modules/accounting/services/accounting.service';
import { listPaymentMethods } from '@modules/accounting/services/payment-method.service';
import { listPublishedAndDraftForms } from '@modules/form/services/slug.service';
import { FormBuilderView } from '@modules/form/views/FormBuilderView';
import { FormListTable } from '@modules/form/components/FormListTable';

export default async function FormBuilderPage({ params }) {
  const { id } = await params;
  const guard = await requirePagePermission({
    moduleId: 'form',
    pagePath: '/form',
    action: 'write',
  });

  if (!guard.authorized) {
    return (
      <Card title="Akses Terbatas">
        <p className="text-xs text-danger">{guard.reason}</p>
      </Card>
    );
  }

  const [allCoas, activePaymentMethods, allForms] = await Promise.all([
    getCoaAccounts(),
    listPaymentMethods({ onlyActive: true }),
    listPublishedAndDraftForms(),
  ]);

  const paymentCoas = allCoas.filter((c) => c.is_payment_method);
  const revenueCoas = allCoas.filter(
    (c) => c.account_type === 'revenue' && c.normal_balance === 'credit'
  );
  const discountCoas = allCoas.filter(
    (c) =>
      (c.account_type === 'revenue' && c.normal_balance === 'debit') ||
      c.account_type === 'expense'
  );

  const existingForm = id === 'new' ? null : allForms.find((f) => f.id === id) || null;

  return (
    <div className="space-y-8">
      <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-text-primary">
            {existingForm ? `Edit Formulir: ${existingForm.title}` : 'Pembuatan Formulir Publik'}
          </h1>
          <p className="text-xs text-text-muted">
            {existingForm
              ? 'Perbarui isian pertanyaan, pengaturan harga/diskon, atau metode pembayaran tanpa membuat formulir baru'
              : 'Susun kartu pertanyaan dinamis, tambah section/halaman, atur diskon, dan metode pembayaran terhubung COA'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {existingForm && (
            <Link href="/form/builder/new">
              <Button variant="secondary" size="sm">
                <Icon name="Plus" size={14} />
                <span>Buat Formulir Baru</span>
              </Button>
            </Link>
          )}
          <Link href="/form/theme">
            <Button variant="secondary" size="sm">
              <Icon name="Palette" size={14} />
              <span>Tema Halaman Publik</span>
            </Button>
          </Link>
        </div>
      </div>

      <FormBuilderView
        key={existingForm?.id || 'new'}
        initialForm={existingForm}
        paymentMethods={activePaymentMethods}
        paymentCoas={paymentCoas}
        revenueCoas={
          revenueCoas.length > 0
            ? revenueCoas
            : allCoas.filter((c) => c.account_type === 'revenue')
        }
        discountCoas={discountCoas.length > 0 ? discountCoas : allCoas}
      />

      <FormListTable forms={allForms} />
    </div>
  );
}
