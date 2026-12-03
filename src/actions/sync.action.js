'use server';

import {
  pullSyncRequestSchema,
  pushSyncRequestSchema,
} from '@/schemas/sync-payload.schema';
import { getAuthenticatedAdminProfile } from '@security/rbac-guard';
import { createSupabaseServerClient } from '@/supabase/server';

const EMPTY_CHANGES = {
  coa_accounts: { created: [], updated: [], deleted: [] },
  finance_transactions: { created: [], updated: [], deleted: [] },
  journal_entries: { created: [], updated: [], deleted: [] },
  dynamic_forms: { created: [], updated: [], deleted: [] },
  form_submissions: { created: [], updated: [], deleted: [] },
  print_templates: { created: [], updated: [], deleted: [] },
};

export async function pullChangesAction(rawInput) {
  const parsed = pullSyncRequestSchema.safeParse(rawInput || {});
  if (!parsed.success) {
    return { ok: false, error: 'Parameter pull sinkronisasi tidak valid.' };
  }

  const admin = await getAuthenticatedAdminProfile();
  if (!admin) {
    return { ok: false, error: 'Sesi tidak terautentikasi.' };
  }

  const serverTimestamp = Date.now();

  try {
    const supabase = await createSupabaseServerClient();
    const isInitialSync = !parsed.data.lastPulledAt;
    const sinceIso = parsed.data.lastPulledAt
      ? new Date(parsed.data.lastPulledAt).toISOString()
      : '1970-01-01T00:00:00.000Z';

    const [{ data: coaRows }, { data: txRows }] = await Promise.all([
      supabase.from('coa_accounts').select('*').gt('updated_at', sinceIso),
      supabase.from('finance_transactions').select('*').gt('updated_at', sinceIso),
    ]);

    const tombstonesByTable = {
      coa_accounts: [],
      finance_transactions: [],
      journal_entries: [],
      dynamic_forms: [],
      form_submissions: [],
      print_templates: [],
    };

    if (!isInitialSync) {
      try {
        const { data: deletedRows } = await supabase
          .from('deleted_records')
          .select('table_name, record_id')
          .gt('deleted_at', sinceIso);

        if (Array.isArray(deletedRows)) {
          for (const row of deletedRows) {
            if (Array.isArray(tombstonesByTable[row.table_name])) {
              tombstonesByTable[row.table_name].push(row.record_id);
            }
          }
        }
      } catch {
        // Abaikan jika migrasi deleted_records belum dijalankan
      }
    }

    return {
      ok: true,
      changes: {
        ...EMPTY_CHANGES,
        coa_accounts: {
          created: isInitialSync ? coaRows || [] : [],
          updated: isInitialSync ? [] : coaRows || [],
          deleted: tombstonesByTable.coa_accounts,
        },
        finance_transactions: {
          created: isInitialSync ? txRows || [] : [],
          updated: isInitialSync ? [] : txRows || [],
          deleted: tombstonesByTable.finance_transactions,
        },
        journal_entries: {
          created: [],
          updated: [],
          deleted: tombstonesByTable.journal_entries,
        },
        form_submissions: {
          created: [],
          updated: [],
          deleted: tombstonesByTable.form_submissions,
        },
      },
      timestamp: serverTimestamp,
    };
  } catch {
    return { ok: false, error: 'Gagal menarik sinkronisasi dari basis data.' };
  }
}

export async function pushChangesAction(rawInput) {
  const parsed = pushSyncRequestSchema.safeParse(rawInput || {});
  if (!parsed.success) {
    return { ok: false, error: 'Payload push sinkronisasi tidak valid.' };
  }

  const admin = await getAuthenticatedAdminProfile();
  if (!admin) {
    return { ok: false, error: 'Sesi tidak terautentikasi.' };
  }

  try {
    const supabase = await createSupabaseServerClient();
    const createdTx = parsed.data.changes.finance_transactions?.created || [];

    for (const item of createdTx) {
      await supabase.from('finance_transactions').upsert(
        {
          idempotency_key: item.idempotency_key,
          direction: item.direction,
          qty: Number(item.qty || 1),
          unit_amount: item.unit_amount,
          amount: item.amount,
          payment_coa_id: item.payment_coa_id,
          counterpart_coa_id: item.counterpart_coa_id || null,
          payer_or_payee: item.payer_or_payee || '-',
          reference_title: item.reference_title || '-',
          status: 'pending',
          notes: item.notes || '',
          created_by: admin.id,
        },
        { onConflict: 'idempotency_key', ignoreDuplicates: true }
      );
    }

    return { ok: true };
  } catch {
    return { ok: false, error: 'Gagal menyimpan antrean offline ke server.' };
  }
}
