'use server';

import { revalidatePath } from 'next/cache';
import { financeTransactionInputSchema } from '../schemas/finance.schema';
import { multiplyUnitByQty } from '@/lib/currency';
import { enforceRateLimit } from '@security/rate-limiter';
import { requirePagePermission } from '@security/rbac-guard';
import { sanitizePlainText } from '@security/sanitizer';
import { writeAuditLog } from '@security/audit-logger';
import { buildAutomatedJournalPayload } from '@modules/accounting/engines/entry-strategy';
import { getAccountingSettings } from '@modules/accounting/services/accounting.service';
import { createSupabaseServerClient } from '@/supabase/server';

export async function createFinanceTransactionAction(rawInput) {
  const parsed = financeTransactionInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message || 'Data transaksi tidak valid.' };
  }

  const rate = await enforceRateLimit('serverMutation');
  if (!rate.allowed) {
    return { ok: false, error: 'Batas permintaan tercapai. Tunggu beberapa saat.' };
  }

  const guard = await requirePagePermission({
    moduleId: 'finance',
    pagePath: '/finance/transactions',
    action: 'write',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  const computedAmount = multiplyUnitByQty(parsed.data.unit_amount, parsed.data.qty);
  const cleanPayer = sanitizePlainText(parsed.data.payer_or_payee);
  const cleanRef = sanitizePlainText(parsed.data.reference_title);
  const cleanNotes = sanitizePlainText(parsed.data.notes || '');

  try {
    const supabase = await createSupabaseServerClient();
    const { data: tx, error } = await supabase
      .from('finance_transactions')
      .insert({
        idempotency_key: parsed.data.idempotency_key,
        direction: parsed.data.direction,
        qty: parsed.data.qty,
        unit_amount: parsed.data.unit_amount,
        amount: computedAmount,
        payment_coa_id: parsed.data.payment_coa_id,
        counterpart_coa_id: parsed.data.counterpart_coa_id,
        payer_or_payee: cleanPayer,
        reference_title: cleanRef,
        status: 'valid',
        verified_by: guard.admin.id,
        verified_at: new Date().toISOString(),
        notes: cleanNotes,
        created_by: guard.admin.id,
      })
      .select()
      .single();

    if (error || !tx) {
      return { ok: false, error: 'Gagal menyimpan transaksi kas.' };
    }

    const accSettings = await getAccountingSettings();
    if (accSettings?.auto_post_from_finance) {
      const autoJournal = buildAutomatedJournalPayload({
        transaction: tx,
        entryMode: accSettings.entry_mode || 'double',
        budgetCoaId: accSettings.default_budget_coa_id,
        budgetContraCoaId: accSettings.default_budget_contra_coa_id,
      });

      const { data: jHeader } = await supabase
        .from('journal_entries')
        .insert({
          source_transaction_id: tx.id,
          entry_mode: autoJournal.entry_mode,
          entry_date: autoJournal.entry_date,
          description: autoJournal.description,
          is_manual: false,
          is_posted: true,
          created_by: guard.admin.id,
        })
        .select()
        .single();

      if (jHeader) {
        await supabase.from('journal_lines').insert(
          autoJournal.lines.map((l) => ({
            journal_entry_id: jHeader.id,
            line_no: l.line_no,
            coa_id: l.coa_id,
            debit: l.debit,
            credit: l.credit,
            dimension: l.dimension,
            memo: l.memo,
          }))
        );
      }
    }

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'finance',
      actionName: 'CREATE_FINANCE_TRANSACTION',
      targetTable: 'finance_transactions',
      targetId: tx.id,
      payloadDiff: {
        transaction_number: tx.transaction_number,
        direction: tx.direction,
        amount: tx.amount,
      },
    });

    revalidatePath('/finance');
    revalidatePath('/finance/transactions');
    revalidatePath('/accounting');
    return { ok: true, transaction: tx };
  } catch {
    return { ok: false, error: 'Terjadi gangguan jaringan saat mencatat transaksi.' };
  }
}
