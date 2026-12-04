'use server';

import { requirePagePermission } from '@security/rbac-guard';
import { isModuleEnabled } from '@core/modules/registry';
import { createSupabaseAdminClient } from '@/supabase/admin';
import { aiFinanceParseSchema } from '../schemas/ai.schema';
import { runFinanceTextParser } from '../engines/ai-orchestrator';

/**
 * Server Action untuk AI Helper pada form input transaksi Finance.
 * Memverifikasi izin tulis Finance (can_write), memanggil AI untuk mengkategorikan
 * kalimat natural (mis. "uang masuk 600rb dari pendaftaran atas nama fadli"),
 * dan mengembalikan draft tervalidasi yang WAJIB dikonfirmasi/diedit oleh admin.
 */
export async function parseFinanceTransactionWithAiAction(rawInput) {
  if (!isModuleEnabled('ai')) {
    return { ok: false, error: 'Modul AI Assistant sedang dinonaktifkan.' };
  }

  const guard = await requirePagePermission({
    moduleId: 'finance',
    pagePath: '/finance/transactions',
    action: 'write',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  const parsed = aiFinanceParseSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || 'Deskripsi transaksi tidak valid.',
    };
  }

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { data: coaAccounts } = await supabaseAdmin
      .from('coa_accounts')
      .select('id, code, name, account_type, is_payment_method, is_active')
      .eq('is_active', true)
      .order('code', { ascending: true });

    return runFinanceTextParser({
      admin: guard.admin,
      text: parsed.data.text,
      coaAccounts: coaAccounts || [],
    });
  } catch (err) {
    return {
      ok: false,
      error: err?.message || 'Gagal menganalisis kalimat transaksi dengan AI.',
    };
  }
}
