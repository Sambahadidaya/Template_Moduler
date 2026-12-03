import { getServerEnv } from '@/config/env.server';
import { addAmounts, formatCurrencyIDR } from '@/lib/currency';
import { formatDateTimeWIB } from '@/lib/date';
import { signHmacSha256 } from '@security/encryption';
import { createSupabaseAdminClient } from '@/supabase/admin';

export const DEFAULT_NOTIFICATION_SETTINGS = {
  id: 1,
  realtime_enabled: false,
  recap_enabled: false,
  recipient_emails: [],
  notify_all_forms: true,
  trigger_form_ids: [],
  subject_template: '[Notifikasi Formulir] Pendaftaran Baru: {{form_title}}',
  body_template:
    'Halo Admin,\n\nTerdapat pengisian formulir baru:\n- Formulir: {{form_title}}\n- No. Registrasi: {{submission_number}}\n- Nama Responden: {{respondent_name}}\n- Email: {{respondent_email}}\n- Nominal: {{amount}}\n\nSilakan periksa Antrean Verifikasi pada dashboard.',
  recap_range_mode: 'weekly',
  recap_custom_days: 7,
  gas_notify_webhook_override: '',
  gas_recap_webhook_override: '',
  last_notified_at: null,
  last_recap_at: null,
};

function interpolateTemplate(templateStr, vars = {}) {
  return String(templateStr || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key) =>
    vars[key] !== undefined && vars[key] !== null ? String(vars[key]) : '-'
  );
}

export async function getNotificationSettingsFromDb() {
  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { data } = await supabaseAdmin
      .from('notification_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle();

    if (data) {
      return {
        ...DEFAULT_NOTIFICATION_SETTINGS,
        ...data,
        recipient_emails: Array.isArray(data.recipient_emails) ? data.recipient_emails : [],
        trigger_form_ids: Array.isArray(data.trigger_form_ids) ? data.trigger_form_ids : [],
      };
    }
  } catch {
    // Fallback default bila migrasi 012 belum dijalankan
  }
  return DEFAULT_NOTIFICATION_SETTINGS;
}

export async function recordNotificationLog({
  channel,
  status,
  recipientCount = 0,
  summary = '',
  errorDetail = null,
}) {
  try {
    const supabaseAdmin = createSupabaseAdminClient();
    await supabaseAdmin.from('notification_logs').insert({
      channel,
      status,
      recipient_count: recipientCount,
      summary: String(summary).slice(0, 500),
      error_detail: errorDetail ? String(errorDetail).slice(0, 400) : null,
    });
  } catch {
    // Jangan gagalkan alur utama bila tabel log belum dimigrasikan
  }
}

export async function postSignedPayloadToGasWebhook(webhookUrl, eventPayload) {
  const env = getServerEnv();
  const signingSecret = env.GAS_SHARED_SECRET || env.APP_SIGNING_SECRET;
  const timestamp = String(Math.floor(Date.now() / 1000));
  const bodyJson = JSON.stringify({
    ...eventPayload,
    timestamp: Number(timestamp),
  });
  const signature = signHmacSha256(signingSecret, `${timestamp}.${bodyJson}`);

  const response = await fetch(webhookUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Webhook-Timestamp': timestamp,
      'X-Webhook-Signature': signature,
    },
    body: bodyJson,
    redirect: 'follow',
    signal: AbortSignal.timeout(6500),
  });

  const textBody = await response.text().catch(() => '');
  if (!response.ok) {
    throw new Error(`GAS merespons HTTP ${response.status}: ${textBody.slice(0, 120)}`);
  }

  return { ok: true, rawResponse: textBody };
}

/**
 * Mengirim notifikasi realtime otomatis ke Google Apps Script (Notify.gs)
 * setiap kali ada data baru masuk pada formulir yang dipantau.
 */
export async function dispatchRealtimeFormGmailNotification({
  formId,
  formTitle,
  submissionNumber,
  respondentName,
  respondentEmail,
  amount,
  qty = 1,
  answers = {},
  forceSendTest = false,
}) {
  const env = getServerEnv();
  const settings = await getNotificationSettingsFromDb();

  if (!forceSendTest && !settings.realtime_enabled) {
    return { sent: false, reason: 'disabled' };
  }

  if (
    !forceSendTest &&
    !settings.notify_all_forms &&
    formId &&
    !settings.trigger_form_ids.includes(formId)
  ) {
    return { sent: false, reason: 'form_not_selected' };
  }

  const recipients = settings.recipient_emails || [];
  if (recipients.length === 0) {
    return { sent: false, reason: 'no_recipients' };
  }

  const targetUrl =
    settings.gas_notify_webhook_override || env.GAS_NOTIFY_WEBHOOK_URL || '';
  if (!targetUrl) {
    await recordNotificationLog({
      channel: forceSendTest ? 'test_ping' : 'realtime_form',
      status: 'skipped',
      recipientCount: recipients.length,
      summary: `URL Webhook GAS belum diisi untuk ${submissionNumber}`,
    });
    return { sent: false, reason: 'missing_webhook_url' };
  }

  const formattedAmount = formatCurrencyIDR(amount || 0);
  const submittedAtWib = formatDateTimeWIB(new Date());
  const templateVars = {
    form_title: formTitle || 'Formulir Publik',
    submission_number: submissionNumber || '-',
    respondent_name: respondentName || '-',
    respondent_email: respondentEmail || '-',
    amount: formattedAmount,
    qty: String(qty || 1),
    submitted_at: submittedAtWib,
  };

  const subject = interpolateTemplate(settings.subject_template, templateVars);
  const plainBody = interpolateTemplate(settings.body_template, templateVars);

  try {
    await postSignedPayloadToGasWebhook(targetUrl, {
      event: forceSendTest ? 'test_notification' : 'new_form_submission',
      recipients,
      subject,
      body_text: plainBody,
      sheet_row: {
        submitted_at: submittedAtWib,
        submission_number: submissionNumber || '-',
        form_title: formTitle || '-',
        respondent_name: respondentName || '-',
        respondent_email: respondentEmail || '-',
        qty: Number(qty || 1),
        amount_formatted: formattedAmount,
        answers_summary: JSON.stringify(answers || {}),
      },
    });

    try {
      const supabaseAdmin = createSupabaseAdminClient();
      await supabaseAdmin
        .from('notification_settings')
        .update({ last_notified_at: new Date().toISOString() })
        .eq('id', 1);
    } catch {
      // Abaikan bila kolom belum dimigrasikan
    }

    await recordNotificationLog({
      channel: forceSendTest ? 'test_ping' : 'realtime_form',
      status: 'sent',
      recipientCount: recipients.length,
      summary: `${subject} -> ${recipients.join(', ')}`,
    });

    return { sent: true };
  } catch (err) {
    await recordNotificationLog({
      channel: forceSendTest ? 'test_ping' : 'realtime_form',
      status: 'failed',
      recipientCount: recipients.length,
      summary: `Gagal mengirim ${submissionNumber}`,
      errorDetail: err?.message || 'Koneksi GAS gagal',
    });
    return { sent: false, reason: err?.message || 'Gagal menghubungi GAS' };
  }
}

/**
 * Menyusun teks rekapan pendaftaran & pembayaran formulir selama:
 * - Seminggu terakhir (weekly = 7 hari)
 * - Sebulan terakhir (monthly = 30 hari)
 * - Custom hari (custom_days)
 */
export async function compileFormRecapSummary({
  rangeModeOverride = '',
  customDaysOverride = 0,
} = {}) {
  const settings = await getNotificationSettingsFromDb();
  const mode = rangeModeOverride || settings.recap_range_mode || 'weekly';
  const days =
    mode === 'weekly'
      ? 7
      : mode === 'monthly'
        ? 30
        : Math.max(1, Math.min(365, Number(customDaysOverride || settings.recap_custom_days || 7)));

  const cutoffDate = new Date(Date.now() - days * 86400 * 1000);
  const cutoffIso = cutoffDate.toISOString();

  const supabaseAdmin = createSupabaseAdminClient();
  let query = supabaseAdmin
    .from('form_submissions')
    .select('id, submission_number, form_id, respondent_name, respondent_email, qty, amount, status, submitted_at, dynamic_forms(title)')
    .gte('submitted_at', cutoffIso)
    .order('submitted_at', { ascending: false });

  if (!settings.notify_all_forms && settings.trigger_form_ids.length > 0) {
    query = query.in('form_id', settings.trigger_form_ids);
  }

  const { data: rows } = await query;
  const submissions = Array.isArray(rows) ? rows : [];

  const byForm = new Map();
  let totalValidCount = 0;
  let totalPendingCount = 0;
  let totalRejectedCount = 0;
  const validAmounts = [];
  const pendingAmounts = [];

  for (const sub of submissions) {
    const fTitle = sub.dynamic_forms?.title || 'Formulir Tanpa Judul';
    if (!byForm.has(fTitle)) {
      byForm.set(fTitle, {
        title: fTitle,
        total: 0,
        valid: 0,
        pending: 0,
        rejected: 0,
        validAmounts: [],
      });
    }
    const bucket = byForm.get(fTitle);
    bucket.total += 1;

    if (sub.status === 'valid') {
      bucket.valid += 1;
      totalValidCount += 1;
      bucket.validAmounts.push(sub.amount);
      validAmounts.push(sub.amount);
    } else if (sub.status === 'pending') {
      bucket.pending += 1;
      totalPendingCount += 1;
      pendingAmounts.push(sub.amount);
    } else {
      bucket.rejected += 1;
      totalRejectedCount += 1;
    }
  }

  const totalValidAmountStr = addAmounts(...validAmounts);
  const totalPendingAmountStr = addAmounts(...pendingAmounts);

  const periodLabel =
    mode === 'weekly'
      ? '7 Hari Terakhir (Mingguan)'
      : mode === 'monthly'
        ? '30 Hari Terakhir (Bulanan)'
        : `${days} Hari Terakhir (Custom)`;

  const lines = [
    `LAPORAN REKAPAN PENDAFTARAN & FORMULIR (${periodLabel.toUpperCase()})`,
    `Rentang Waktu : ${formatDateTimeWIB(cutoffDate)} s/d ${formatDateTimeWIB(new Date())}`,
    '====================================================================',
    `Total Pendaftar Masuk      : ${submissions.length} responden`,
    `- Terverifikasi Valid      : ${totalValidCount} (${formatCurrencyIDR(totalValidAmountStr)})`,
    `- Menunggu Verifikasi      : ${totalPendingCount} (${formatCurrencyIDR(totalPendingAmountStr)})`,
    `- Ditolak                  : ${totalRejectedCount}`,
    '',
    'RINCIAN PER FORMULIR:',
  ];

  if (byForm.size === 0) {
    lines.push('- Belum ada responden baru pada periode ini.');
  } else {
    for (const item of byForm.values()) {
      const formSum = formatCurrencyIDR(addAmounts(...item.validAmounts));
      lines.push(
        `• ${item.title}: Total ${item.total} pendaftar (Valid: ${item.valid} [${formSum}], Pending: ${item.pending}, Ditolak: ${item.rejected})`
      );
    }
  }

  if (submissions.length > 0) {
    lines.push('', '15 PENDAFTAR TERBARU:');
    for (const s of submissions.slice(0, 15)) {
      lines.push(
        `- [${s.submission_number}] ${s.respondent_name} (${s.dynamic_forms?.title || '-'}) — ${formatCurrencyIDR(s.amount)} [${String(s.status).toUpperCase()}]`
      );
    }
  }

  lines.push(
    '',
    '-- Pesan otomatis dari Sistem Administrasi Keuangan & Formulir --'
  );

  const subject = `[Rekap Otomatis - ${periodLabel}] ${submissions.length} Pendaftar Formulir`;
  const recapText = lines.join('\n');

  return {
    settings,
    days,
    periodLabel,
    subject,
    recapText,
    recipients: settings.recipient_emails || [],
    stats: {
      totalSubmissions: submissions.length,
      validCount: totalValidCount,
      pendingCount: totalPendingCount,
      rejectedCount: totalRejectedCount,
      validAmountFormatted: formatCurrencyIDR(totalValidAmountStr),
    },
  };
}
