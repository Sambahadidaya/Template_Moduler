'use server';

import { revalidatePath } from 'next/cache';
import { manualJournalEntrySchema } from '../schemas/accounting.schema';
import { requirePagePermission } from '@security/rbac-guard';
import { sanitizePlainText } from '@security/sanitizer';
import { writeAuditLog } from '@security/audit-logger';
import { createSupabaseServerClient } from '@/supabase/server';

export async function createManualJournalAction(rawInput) {
  const parsed = manualJournalEntrySchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message || 'Data jurnal umum tidak seimbang.' };
  }

  const guard = await requirePagePermission({
    moduleId: 'accounting',
    pagePath: '/accounting/journal',
    action: 'write',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  const cleanDesc = sanitizePlainText(parsed.data.description);

  try {
    const supabase = await createSupabaseServerClient();
    const { data: entry, error: entryErr } = await supabase
      .from('journal_entries')
      .insert({
        entry_mode: parsed.data.entry_mode,
        entry_date: parsed.data.entry_date,
        description: cleanDesc,
        receipt_hash_sha256: parsed.data.receipt_hash_sha256 || null,
        is_manual: true,
        is_posted: true,
        is_reversal: false,
        created_by: guard.admin.id,
      })
      .select()
      .single();

    if (entryErr || !entry) {
      return { ok: false, error: 'Gagal membuat header jurnal umum.' };
    }

    const lineRows = parsed.data.lines.map((line, index) => ({
      journal_entry_id: entry.id,
      line_no: index + 1,
      coa_id: line.coa_id,
      debit: line.debit,
      credit: line.credit,
      dimension: line.dimension || 'accrual',
      memo: sanitizePlainText(line.memo || ''),
    }));

    const { error: linesErr } = await supabase.from('journal_lines').insert(lineRows);
    if (linesErr) {
      return { ok: false, error: 'Baris jurnal gagal disimpan karena tidak seimbang.' };
    }

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'accounting',
      actionName: 'CREATE_GENERAL_JOURNAL',
      targetTable: 'journal_entries',
      targetId: entry.id,
      payloadDiff: { entry_number: entry.entry_number, entry_mode: entry.entry_mode },
    });

    revalidatePath('/accounting');
    revalidatePath('/accounting/journal');
    revalidatePath('/accounting/ledger');
    revalidatePath('/accounting/trial-balance');
    revalidatePath('/accounting/worksheet');
    revalidatePath('/accounting/reports');
    return { ok: true, entry: { ...entry, lines: lineRows } };
  } catch {
    return { ok: false, error: 'Terjadi gangguan saat memposting jurnal umum.' };
  }
}
