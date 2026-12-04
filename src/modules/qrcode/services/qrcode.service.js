import { createSupabaseServerClient } from '@/supabase/server';
import { createSupabaseAdminClient } from '@/supabase/admin';
import { DEFAULT_QR_DESIGN } from './qr-renderer.service';

export async function listQrCodes({ limit = 250 } = {}) {
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from('qr_codes')
      .select('id, qr_code_no, qr_name, qr_content, content_type, created_at, updated_at')
      .order('qr_code_no', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error || !Array.isArray(data)) return [];
    return data;
  } catch {
    return [];
  }
}

export async function getNextQrCodeNo() {
  try {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase
      .from('qr_codes')
      .select('qr_code_no')
      .order('qr_code_no', { ascending: false })
      .limit(1)
      .maybeSingle();

    const currentMax = Number(data?.qr_code_no || 0);
    return Math.min(32767, Math.max(1, currentMax + 1));
  } catch {
    return 1;
  }
}

export async function listQrDesignTemplates() {
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from('qr_design_templates')
      .select('*')
      .order('is_default', { ascending: false })
      .order('updated_at', { ascending: false });

    if (error || !Array.isArray(data) || data.length === 0) {
      return [DEFAULT_QR_DESIGN];
    }

    return data.map((row) => ({
      ...DEFAULT_QR_DESIGN,
      ...row,
    }));
  } catch {
    return [DEFAULT_QR_DESIGN];
  }
}

export async function getQrDesignTemplateById(templateId) {
  if (!templateId) return null;
  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { data, error } = await supabaseAdmin
      .from('qr_design_templates')
      .select('*')
      .eq('id', templateId)
      .maybeSingle();

    if (error || !data) return null;
    return {
      ...DEFAULT_QR_DESIGN,
      ...data,
    };
  } catch {
    return null;
  }
}

export async function getDefaultQrDesignTemplate() {
  const templates = await listQrDesignTemplates();
  return templates.find((t) => t.is_default) || templates[0] || DEFAULT_QR_DESIGN;
}

export async function getQrcodeDashboardData() {
  const [qrList, templates] = await Promise.all([
    listQrCodes({ limit: 500 }),
    listQrDesignTemplates(),
  ]);

  let mvRows = [];
  let lastRefreshedAt = new Date().toISOString();

  try {
    const supabase = await createSupabaseServerClient();
    const [mvRes, logRes] = await Promise.all([
      supabase
        .from('mv_qrcode_dashboard')
        .select('period_ym, total_qr_count, url_qr_count, text_qr_count')
        .order('period_ym', { ascending: true }),
      supabase
        .from('mv_refresh_log')
        .select('last_refreshed_at')
        .eq('view_name', 'mv_qrcode_dashboard')
        .maybeSingle(),
    ]);

    if (Array.isArray(mvRes.data)) {
      mvRows = mvRes.data;
    }
    if (logRes.data?.last_refreshed_at) {
      lastRefreshedAt = logRes.data.last_refreshed_at;
    }
  } catch {
    // Fallback dari daftar qrList jika MV belum di-refresh
  }

  const currentYm = new Date().toISOString().slice(0, 7);
  const totalQrCount = qrList.length;
  const urlCount = qrList.filter((item) => item.content_type === 'url').length;
  const textCount = totalQrCount - urlCount;
  const thisMonthCount = qrList.filter(
    (item) => String(item.created_at || '').slice(0, 7) === currentYm
  ).length;

  // Bangun seri grafik bulanan dari MV (atau fallback dari qrList bila MV kosong)
  let monthlySeries = mvRows;
  if (monthlySeries.length === 0 && qrList.length > 0) {
    const grouped = new Map();
    for (const item of qrList) {
      const ym = String(item.created_at || currentYm).slice(0, 7);
      const prev = grouped.get(ym) || {
        period_ym: ym,
        total_qr_count: 0,
        url_qr_count: 0,
        text_qr_count: 0,
      };
      prev.total_qr_count += 1;
      if (item.content_type === 'url') {
        prev.url_qr_count += 1;
      } else {
        prev.text_qr_count += 1;
      }
      grouped.set(ym, prev);
    }
    monthlySeries = Array.from(grouped.values()).sort((a, b) =>
      a.period_ym.localeCompare(b.period_ym)
    );
  }

  const defaultTemplate = templates.find((t) => t.is_default) || templates[0] || DEFAULT_QR_DESIGN;

  return {
    totalQrCount,
    thisMonthCount,
    urlCount,
    textCount,
    templatesCount: templates.length,
    defaultTemplate,
    templates,
    monthlySeries,
    recentQrCodes: qrList.slice(0, 8),
    allQrCodes: qrList,
    lastRefreshedAt,
  };
}
