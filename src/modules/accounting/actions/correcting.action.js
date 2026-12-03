'use server';

import { revalidatePath } from 'next/cache';
import { correctingEntrySchema } from '../schemas/accounting.schema';
import { requirePagePermission } from '@security/rbac-guard';
import { sanitizePlainText } from '@security/sanitizer';
import { writeAuditLog } from '@security/audit-logger';
import { createSupabaseServerClient } from '@/supabase/server';

export async function createCorrectingJournalAction(rawInput) {
  const parsed = correctingEntrySchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || 'Data jurnal koreksi tidak seimbang.',
    };
  }

  const guard = await requirePagePermission({
    moduleId: 'accounting',
    pagePath: '/accounting/correction',
    action: 'write',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  const cleanReason = sanitizePlainText(parsed.data.reason);
  const cleanDesc = sanitizePlainText(parsed.data.description);
  const isAdjustingOrigin = parsed.data.origin_kind === 'adjusting';

  try {
    const supabase = await createSupabaseServerClient();
    const { data: entry, error: entryErr } = await supabase
      .from('correcting_entries')
      .insert({
        period_ym: parsed.data.period_ym,
        entry_date: parsed.data.entry_date,
        correction_type: parsed.data.correction_type,
        original_journal_id: isAdjustingOrigin ? null : parsed.data.origin_entry_id,
        original_adjusting_id: isAdjustingOrigin ? parsed.data.origin_entry_id : null,
        reason: cleanReason,
        description: cleanDesc,
        is_posted: true,
        created_by: guard.admin.id,
      })
      .select()
      .single();

    if (entryErr || !entry) {
      return {
        ok: false,
        error:
          entryErr?.code === '23505'
            ? 'Jurnal asal tersebut sudah pernah dibalik (reversal) sebelumnya.'
            : 'Gagal menerbitkan jurnal koreksi. Pastikan migrasi 006 sudah dijalankan.',
      };
    }

    const lineRows = parsed.data.lines.map((line, index) => ({
      correcting_entry_id: entry.id,
      line_no: index + 1,
      coa_id: line.coa_id,
      debit: line.debit,
      credit: line.credit,
      memo: sanitizePlainText(line.memo || ''),
    }));

    const { error: linesErr } = await supabase.from('correcting_lines').insert(lineRows);
    if (linesErr) {
      return { ok: false, error: 'Baris jurnal koreksi tidak seimbang.' };
    }

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'accounting',
      actionName: 'CREATE_CORRECTING_JOURNAL',
      targetTable: 'correcting_entries',
      targetId: entry.id,
      payloadDiff: {
        entry_number: entry.entry_number,
        correction_type: entry.correction_type,
        origin_id: parsed.data.origin_entry_id,
        reason: cleanReason,
      },
    });

    revalidatePath('/accounting');
    revalidatePath('/accounting/correction');
    revalidatePath('/accounting/ledger');
    revalidatePath('/accounting/trial-balance');
    revalidatePath('/accounting/worksheet');
    revalidatePath('/accounting/reports');
    return { ok: true, entry: { ...entry, lines: lineRows } };
  } catch {
    return { ok: false, error: 'Terjadi gangguan saat memposting jurnal koreksi.' };
  }
}
