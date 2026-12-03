'use server';

import { revalidatePath } from 'next/cache';
import { adjustingEntrySchema } from '../schemas/accounting.schema';
import { requirePagePermission } from '@security/rbac-guard';
import { sanitizePlainText } from '@security/sanitizer';
import { writeAuditLog } from '@security/audit-logger';
import { createSupabaseServerClient } from '@/supabase/server';

export async function createAdjustingJournalAction(rawInput) {
  const parsed = adjustingEntrySchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || 'Data jurnal penyesuaian tidak seimbang.',
    };
  }

  const guard = await requirePagePermission({
    moduleId: 'accounting',
    pagePath: '/accounting/adjusting',
    action: 'write',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  const cleanDesc = sanitizePlainText(parsed.data.description);

  try {
    const supabase = await createSupabaseServerClient();
    const { data: entry, error: entryErr } = await supabase
      .from('adjusting_entries')
      .insert({
        period_ym: parsed.data.period_ym,
        entry_date: parsed.data.entry_date,
        adjustment_type: parsed.data.adjustment_type,
        description: cleanDesc,
        is_posted: true,
        created_by: guard.admin.id,
      })
      .select()
      .single();

    if (entryErr || !entry) {
      return {
        ok: false,
        error: entryErr?.message?.includes('ditutup')
          ? 'Periode akuntansi tersebut sudah ditutup.'
          : 'Gagal menyimpan jurnal penyesuaian. Pastikan migrasi 006 sudah dijalankan.',
      };
    }

    const lineRows = parsed.data.lines.map((line, index) => ({
      adjusting_entry_id: entry.id,
      line_no: index + 1,
      coa_id: line.coa_id,
      debit: line.debit,
      credit: line.credit,
      memo: sanitizePlainText(line.memo || ''),
    }));

    const { error: linesErr } = await supabase.from('adjusting_lines').insert(lineRows);
    if (linesErr) {
      return { ok: false, error: 'Baris jurnal penyesuaian tidak seimbang.' };
    }

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'accounting',
      actionName: 'CREATE_ADJUSTING_JOURNAL',
      targetTable: 'adjusting_entries',
      targetId: entry.id,
      payloadDiff: {
        entry_number: entry.entry_number,
        adjustment_type: entry.adjustment_type,
        period_ym: entry.period_ym,
      },
    });

    revalidatePath('/accounting');
    revalidatePath('/accounting/adjusting');
    revalidatePath('/accounting/ledger');
    revalidatePath('/accounting/trial-balance');
    revalidatePath('/accounting/worksheet');
    revalidatePath('/accounting/reports');
    return { ok: true, entry: { ...entry, lines: lineRows } };
  } catch {
    return { ok: false, error: 'Terjadi gangguan saat memposting jurnal penyesuaian.' };
  }
}
