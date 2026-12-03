'use server';

import { printDocumentRequestSchema } from '../schemas/finance.schema';
import { requirePagePermission } from '@security/rbac-guard';
import { listFinanceTransactions } from '../services/cashflow.service';
import { buildPrintableDocumentPdf } from '../services/invoice-builder.service';
import { getCoaAccounts } from '@modules/accounting/services/accounting.service';
import { createSupabaseServerClient } from '@/supabase/server';

export async function generatePrintableDocumentAction(rawInput) {
  const parsed = printDocumentRequestSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Permintaan cetak dokumen tidak valid.' };
  }

  const guard = await requirePagePermission({
    moduleId: 'finance',
    pagePath: '/finance/documents',
    action: 'read',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  try {
    const [txList, coaList] = await Promise.all([
      listFinanceTransactions(),
      getCoaAccounts(),
    ]);

    const targetTx = txList.find((t) => t.id === parsed.data.transaction_id);
    if (!targetTx) {
      return { ok: false, error: 'Data transaksi tidak ditemukan.' };
    }

    let customTemplate = null;
    const supabase = await createSupabaseServerClient();
    const { data: tpl } = await supabase
      .from('print_templates')
      .select('*')
      .eq('template_type', parsed.data.document_type)
      .eq('is_default', true)
      .maybeSingle();
    if (tpl) customTemplate = tpl;

    const paymentCoa = coaList.find((c) => c.id === targetTx.payment_coa_id);

    const pdfOutput = await buildPrintableDocumentPdf({
      transaction: targetTx,
      paymentMethodName: paymentCoa?.name || 'Rekening Terverifikasi',
      documentType: parsed.data.document_type,
      customTemplate,
    });

    return {
      ok: true,
      ...pdfOutput,
    };
  } catch {
    return { ok: false, error: 'Gagal merender dokumen PDF Kwitansi/Invoice.' };
  }
}
