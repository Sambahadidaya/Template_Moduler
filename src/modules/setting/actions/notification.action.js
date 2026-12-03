'use server';

import { revalidatePath } from 'next/cache';
import { getServerEnv } from '@/config/env.server';
import { notificationSettingsSchema } from '../schemas/setting.schema';
import {
  compileFormRecapSummary,
  dispatchRealtimeFormGmailNotification,
  getNotificationSettingsFromDb,
  postSignedPayloadToGasWebhook,
  recordNotificationLog,
} from '../services/gas-webhook.service';
import { listPublishedAndDraftForms } from '@modules/form/services/slug.service';
import { enforceRateLimit } from '@security/rate-limiter';
import { requirePagePermission } from '@security/rbac-guard';
import { sanitizePlainText } from '@security/sanitizer';
import { writeAuditLog } from '@security/audit-logger';
import { createSupabaseAdminClient } from '@/supabase/admin';

export async function getNotificationManagementData() {
  const env = getServerEnv();
  const [settings, forms] = await Promise.all([
    getNotificationSettingsFromDb(),
    listPublishedAndDraftForms(),
  ]);

  let logs = [];
  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { data } = await supabaseAdmin
      .from('notification_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(40);
    if (Array.isArray(data)) logs = data;
  } catch {
    logs = [];
  }

  return {
    settings,
    forms: forms.map((f) => ({ id: f.id, title: f.title, is_published: f.is_published })),
    logs,
    envStatus: {
      hasNotifyUrlEnv: Boolean(env.GAS_NOTIFY_WEBHOOK_URL),
      hasRecapUrlEnv: Boolean(env.GAS_RECAP_WEBHOOK_URL),
      hasGasSecretEnv: Boolean(env.GAS_SHARED_SECRET),
      hasRecapEndpointSecretEnv: Boolean(env.RECAP_ENDPOINT_SECRET),
      recapEndpointUrl: `${env.APP_BASE_URL}/api/webhooks/gas-recap`,
    },
  };
}

export async function saveNotificationSettingsAction(rawInput) {
  const parsed = notificationSettingsSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || 'Konfigurasi notifikasi Gmail tidak valid.',
    };
  }

  const rate = await enforceRateLimit('serverMutation');
  if (!rate.allowed) {
    return { ok: false, error: 'Terlalu banyak permintaan penyimpanan.' };
  }

  const guard = await requirePagePermission({
    moduleId: 'setting',
    pagePath: '/setting/notifications',
    action: 'write',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const payload = {
      id: 1,
      realtime_enabled: parsed.data.realtime_enabled,
      recap_enabled: parsed.data.recap_enabled,
      recipient_emails: parsed.data.recipient_emails.map((e) => e.toLowerCase()),
      notify_all_forms: parsed.data.notify_all_forms,
      trigger_form_ids: parsed.data.trigger_form_ids,
      subject_template: sanitizePlainText(parsed.data.subject_template),
      body_template: parsed.data.body_template,
      recap_range_mode: parsed.data.recap_range_mode,
      recap_custom_days: parsed.data.recap_custom_days,
      gas_notify_webhook_override: parsed.data.gas_notify_webhook_override || '',
      gas_recap_webhook_override: parsed.data.gas_recap_webhook_override || '',
      updated_by: guard.admin.id,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabaseAdmin
      .from('notification_settings')
      .upsert(payload)
      .select()
      .single();

    if (error) {
      return {
        ok: false,
        error: 'Gagal menyimpan konfigurasi notifikasi. Pastikan migrasi 012 sudah dijalankan di Supabase.',
      };
    }

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'setting',
      actionName: 'SAVE_GMAIL_GAS_SETTINGS',
      targetTable: 'notification_settings',
      targetId: '1',
      payloadDiff: {
        realtime_enabled: payload.realtime_enabled,
        recap_enabled: payload.recap_enabled,
        recipient_count: payload.recipient_emails.length,
        recap_range_mode: payload.recap_range_mode,
      },
    });

    revalidatePath('/setting/notifications');
    return { ok: true, settings: data };
  } catch {
    return { ok: false, error: 'Terjadi kesalahan saat menyimpan konfigurasi notifikasi.' };
  }
}

export async function sendTestGmailNotificationAction() {
  const rate = await enforceRateLimit('serverMutation');
  if (!rate.allowed) {
    return { ok: false, error: 'Terlalu banyak percobaan pengiriman tes.' };
  }

  const guard = await requirePagePermission({
    moduleId: 'setting',
    pagePath: '/setting/notifications',
    action: 'write',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  const res = await dispatchRealtimeFormGmailNotification({
    formId: null,
    formTitle: 'Contoh Formulir Pengujian',
    submissionNumber: 'REG-TEST-000001',
    respondentName: 'Peserta Uji Coba Webhook',
    respondentEmail: 'peserta.uji@contoh.id',
    amount: '150000.00',
    qty: 1,
    answers: { instansi: 'Unit Pengujian Sistem' },
    forceSendTest: true,
  });

  revalidatePath('/setting/notifications');
  if (!res.sent) {
    return {
      ok: false,
      error:
        res.reason === 'no_recipients'
          ? 'Simpan minimal 1 alamat Gmail Admin penerima terlebih dahulu.'
          : res.reason === 'missing_webhook_url'
            ? 'URL Webhook Notify.gs belum diisi pada .env maupun pada kolom URL Override.'
            : `Pengiriman gagal: ${res.reason}`,
    };
  }

  return { ok: true };
}

export async function sendManualRecapToGmailAction() {
  const rate = await enforceRateLimit('serverMutation');
  if (!rate.allowed) {
    return { ok: false, error: 'Terlalu banyak permintaan pengiriman rekap.' };
  }

  const guard = await requirePagePermission({
    moduleId: 'setting',
    pagePath: '/setting/notifications',
    action: 'write',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  try {
    const env = getServerEnv();
    const recap = await compileFormRecapSummary();

    if (recap.recipients.length === 0) {
      return { ok: false, error: 'Tambahkan dan simpan minimal 1 alamat Gmail penerima terlebih dahulu.' };
    }

    const targetUrl =
      recap.settings.gas_recap_webhook_override ||
      env.GAS_RECAP_WEBHOOK_URL ||
      recap.settings.gas_notify_webhook_override ||
      env.GAS_NOTIFY_WEBHOOK_URL ||
      '';

    if (!targetUrl) {
      return {
        ok: false,
        error: 'URL Webhook GAS belum diisi pada .env maupun kolom URL Override.',
      };
    }

    await postSignedPayloadToGasWebhook(targetUrl, {
      event: 'manual_recap_push',
      recipients: recap.recipients,
      subject: recap.subject,
      body_text: recap.recapText,
      stats: recap.stats,
    });

    await recordNotificationLog({
      channel: 'scheduled_recap',
      status: 'sent',
      recipientCount: recap.recipients.length,
      summary: `Push manual ${recap.subject}`,
    });

    const refreshed = await getNotificationManagementData();
    revalidatePath('/setting/notifications');
    return { ok: true, logs: refreshed.logs };
  } catch (err) {
    return {
      ok: false,
      error: err?.message || 'Gagal mengirim rekapan ke Google Apps Script.',
    };
  }
}
