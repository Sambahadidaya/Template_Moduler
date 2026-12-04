import { createSupabaseAdminClient } from '@/supabase/admin';
import { isModuleEnabled } from '@core/modules/registry';

/**
 * Mengecek apakah profil admin memiliki izin baca (can_read) pada modul tertentu.
 */
export function hasModuleReadAccess(admin, moduleId) {
  if (!admin || !admin.is_active) return false;
  if (!isModuleEnabled(moduleId)) return false;
  if (admin.is_superadmin === true) return true;

  const pageAcls = Array.isArray(admin.page_acl) ? admin.page_acl : [];
  const hasPageRead = pageAcls.some(
    (acl) => acl.module_id === moduleId && Boolean(acl.can_read)
  );
  if (hasPageRead) return true;

  const modPerms = Array.isArray(admin.module_permissions) ? admin.module_permissions : [];
  return modPerms.some((p) => p.module_id === moduleId);
}

/**
 * Mendeteksi apakah pertanyaan user meminta data internal modul tertentu.
 */
export function detectDataQueryIntent(rawQuery = '') {
  const q = String(rawQuery || '').toLowerCase();

  const financeRegex =
    /\b(uang\s+masuk|uang\s+keluar|pemasukan|pengeluaran|cashflow|cash\s*in|cash\s*out|transaksi|saldo\s+kas|kwitansi|invoice|pending\s+pembayaran|finance|keuangan|bayar|nominal|omzet|pendapatan\s+harian)\b/i;
  const accountingRegex =
    /\b(jurnal|neraca|laba\s+rugi|buku\s+besar|ledger|trial\s+balance|coa|bagan\s+akun|akuntansi|accounting|debit|kredit|kertas\s+kerja|worksheet|penyesuaian)\b/i;
  const formRegex =
    /\b(formulir|form\s+publik|responden|pendaftar|submission|isian\s+form|survey|survei)\b/i;
  const qrcodeRegex = /\b(qr\s*code|qrcode|kode\s+qr)\b/i;

  const modules = [];
  if (financeRegex.test(q)) modules.push('finance');
  if (accountingRegex.test(q)) modules.push('accounting');
  if (formRegex.test(q)) modules.push('form');
  if (qrcodeRegex.test(q)) modules.push('qrcode');

  return {
    isDataQuery: modules.length > 0,
    modules,
    dateRange: extractDateRangeFromQuery(q),
  };
}

/**
 * Ekstraksi tanggal sederhana dari pertanyaan bahasa Indonesia/Inggris (mis. "tanggal 1", "hari ini", "bulan ini", "2026-04-01").
 */
export function extractDateRangeFromQuery(query = '') {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth(); // 0-indexed

  // Format eksplisit YYYY-MM-DD
  const isoMatch = query.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (isoMatch) {
    const dayStr = `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
    return {
      label: dayStr,
      fromIso: `${dayStr}T00:00:00.000Z`,
      toIso: `${dayStr}T23:59:59.999Z`,
    };
  }

  // "tanggal 1" / "tgl 15"
  const tglMatch = query.match(/\b(?:tanggal|tgl)\s+(\d{1,2})\b/i);
  if (tglMatch) {
    const dayNum = Math.min(31, Math.max(1, Number(tglMatch[1])));
    const mm = String(month + 1).padStart(2, '0');
    const dd = String(dayNum).padStart(2, '0');
    const dayStr = `${year}-${mm}-${dd}`;
    return {
      label: `Tanggal ${dayNum} (${dayStr})`,
      fromIso: `${dayStr}T00:00:00.000Z`,
      toIso: `${dayStr}T23:59:59.999Z`,
    };
  }

  if (/\b(hari\s+ini|today)\b/i.test(query)) {
    const dayStr = now.toISOString().slice(0, 10);
    return {
      label: `Hari ini (${dayStr})`,
      fromIso: `${dayStr}T00:00:00.000Z`,
      toIso: `${dayStr}T23:59:59.999Z`,
    };
  }

  if (/\b(kemarin|yesterday)\b/i.test(query)) {
    const yesterday = new Date(now.getTime() - 86400 * 1000);
    const dayStr = yesterday.toISOString().slice(0, 10);
    return {
      label: `Kemarin (${dayStr})`,
      fromIso: `${dayStr}T00:00:00.000Z`,
      toIso: `${dayStr}T23:59:59.999Z`,
    };
  }

  // Default: bulan berjalan
  const firstDay = `${year}-${String(month + 1).padStart(2, '0')}-01`;
  const lastDayDate = new Date(year, month + 1, 0).getDate();
  const lastDay = `${year}-${String(month + 1).padStart(2, '0')}-${String(lastDayDate).padStart(2, '0')}`;
  return {
    label: `Bulan berjalan (${firstDay} s.d. ${lastDay})`,
    fromIso: `${firstDay}T00:00:00.000Z`,
    toIso: `${lastDay}T23:59:59.999Z`,
  };
}

export async function queryFinanceContextData(dateRange) {
  const supabaseAdmin = createSupabaseAdminClient();
  const { data: rows } = await supabaseAdmin
    .from('finance_transactions')
    .select(
      'id, transaction_no, direction, total_amount, payer_or_payee, reference_title, verification_status, transaction_date, created_at'
    )
    .gte('created_at', dateRange.fromIso)
    .lte('created_at', dateRange.toIso)
    .order('created_at', { ascending: false })
    .limit(50);

  const list = rows || [];
  let totalIn = 0;
  let totalOut = 0;
  let pendingCount = 0;

  for (const row of list) {
    const amt = Number(row.total_amount || 0);
    if (row.verification_status === 'pending') pendingCount += 1;
    if (row.verification_status !== 'rejected') {
      if (row.direction === 'in') totalIn += amt;
      if (row.direction === 'out') totalOut += amt;
    }
  }

  return {
    module: 'finance',
    period: dateRange.label,
    summary: {
      total_transactions: list.length,
      total_cash_in_idr: totalIn,
      total_cash_out_idr: totalOut,
      net_cashflow_idr: totalIn - totalOut,
      pending_verification_count: pendingCount,
    },
    recent_transactions: list.slice(0, 15).map((r) => ({
      no: r.transaction_no,
      direction: r.direction,
      amount_idr: Number(r.total_amount || 0),
      party: r.payer_or_payee,
      title: r.reference_title,
      status: r.verification_status,
      date: r.transaction_date || String(r.created_at || '').slice(0, 10),
    })),
  };
}

export async function queryAccountingContextData() {
  const supabaseAdmin = createSupabaseAdminClient();
  const [{ count: coaCount }, { data: journals }] = await Promise.all([
    supabaseAdmin.from('coa_accounts').select('id', { count: 'exact', head: true }),
    supabaseAdmin
      .from('journal_entries')
      .select('id, journal_no, entry_type, entry_date, description, total_debit, total_credit')
      .order('entry_date', { ascending: false })
      .limit(15),
  ]);

  return {
    module: 'accounting',
    total_coa_accounts: Number(coaCount || 0),
    recent_journals: (journals || []).map((j) => ({
      no: j.journal_no,
      type: j.entry_type,
      date: j.entry_date,
      description: j.description,
      debit: Number(j.total_debit || 0),
      credit: Number(j.total_credit || 0),
    })),
  };
}

export async function queryFormContextData() {
  const supabaseAdmin = createSupabaseAdminClient();
  const { data: forms } = await supabaseAdmin
    .from('dynamic_forms')
    .select('id, title, form_type, is_published, total_submissions, custom_slug, short_id')
    .order('created_at', { ascending: false })
    .limit(20);

  return {
    module: 'form',
    total_forms: (forms || []).length,
    forms: (forms || []).map((f) => ({
      title: f.title,
      type: f.form_type,
      published: Boolean(f.is_published),
      submissions: Number(f.total_submissions || 0),
      path: `/f/${f.custom_slug || f.short_id}`,
    })),
  };
}

export async function queryQrcodeContextData() {
  const supabaseAdmin = createSupabaseAdminClient();
  const { data: codes, count } = await supabaseAdmin
    .from('qr_codes')
    .select('id, qr_code_no, qr_name, content_type, created_at', { count: 'exact' })
    .order('created_at', { ascending: false })
    .limit(15);

  return {
    module: 'qrcode',
    total_qr_codes: Number(count || 0),
    recent_qr_codes: (codes || []).map((q) => ({
      no: q.qr_code_no,
      name: q.qr_name,
      type: q.content_type,
      created_at: String(q.created_at || '').slice(0, 10),
    })),
  };
}

/**
 * Zero-Trust RBAC Data Query Resolver:
 * 1. Mengecek Config Route apakah modul boleh di-query dari Chat.
 * 2. Mengecek admin_page_acl (can_read) / is_superadmin untuk akun yang login.
 * 3. Jika ditolak -> return blockedByRbac: true TANPA pernah menyentuh data DB.
 */
export async function resolveRbacDataContext({ queryText, admin, settings }) {
  const intent = detectDataQueryIntent(queryText);
  if (!intent.isDataQuery) {
    return {
      isDataQuery: false,
      blockedByRbac: false,
      category: 'general',
      contextText: '',
      accessedModules: [],
    };
  }

  const routeFlags = {
    finance: Boolean(settings?.route_chat_data_finance),
    accounting: Boolean(settings?.route_chat_data_accounting),
    form: Boolean(settings?.route_chat_data_form),
    qrcode: Boolean(settings?.route_chat_data_qrcode),
  };

  const accessedModules = [];
  const dataPayloads = [];

  for (const modId of intent.modules) {
    if (!routeFlags[modId]) {
      return {
        isDataQuery: true,
        blockedByRbac: true,
        category: `data_query_${modId}`,
        blockedReason: `Akses query data modul "${modId}" dari Chat AI sedang dinonaktifkan pada Konfigurasi Route.`,
        contextText: '',
        accessedModules: [],
      };
    }

    if (!hasModuleReadAccess(admin, modId)) {
      return {
        isDataQuery: true,
        blockedByRbac: true,
        category: `data_query_${modId}`,
        blockedReason:
          settings?.unauthorized_data_message ||
          'Anda tidak memiliki akses ke data tersebut.',
        contextText: '',
        accessedModules: [],
      };
    }

    try {
      if (modId === 'finance') {
        dataPayloads.push(await queryFinanceContextData(intent.dateRange));
      } else if (modId === 'accounting') {
        dataPayloads.push(await queryAccountingContextData());
      } else if (modId === 'form') {
        dataPayloads.push(await queryFormContextData());
      } else if (modId === 'qrcode') {
        dataPayloads.push(await queryQrcodeContextData());
      }
      accessedModules.push(modId);
    } catch {
      // Abaikan jika tabel modul belum tersedia
    }
  }

  return {
    isDataQuery: true,
    blockedByRbac: false,
    category: `data_query_${intent.modules[0]}`,
    contextText: JSON.stringify(dataPayloads, null, 2),
    accessedModules,
  };
}
