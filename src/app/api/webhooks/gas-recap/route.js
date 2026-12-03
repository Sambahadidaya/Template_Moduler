import { NextResponse } from 'next/server';
import { getServerEnv } from '@/config/env.server';
import { enforceRateLimit } from '@security/rate-limiter';
import { verifyHmacSha256 } from '@security/encryption';
import { createSupabaseAdminClient } from '@/supabase/admin';
import {
  compileFormRecapSummary,
  recordNotificationLog,
} from '@modules/setting/services/gas-webhook.service';

/**
 * Endpoint Eksternal Khusus Google Apps Script (Recap.gs):
 * 1. Menjaga instance server tetap hidup (warm/keep-alive) saat ditembak oleh Time-driven Trigger GAS.
 * 2. Menyusun teks rekapan formulir (mingguan / bulanan / custom hari) dan mengembalikannya ke GAS untuk dikirim ke Gmail Admin.
 * 3. Mengevaluasi dan mengeksekusi jadwal Auto-Delete Audit Log apabila waktunya tiba.
 *
 * Keamanan: Wajib menyertakan header X-Webhook-Timestamp (anti-replay <= 300 detik) dan X-Webhook-Signature (HMAC-SHA256).
 */
async function evaluateScheduledAuditAutoPurge() {
  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { data: retention } = await supabaseAdmin
      .from('audit_retention_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle();

    if (!retention || !retention.auto_purge_enabled) {
      return { executed: false, reason: 'disabled' };
    }

    const now = new Date();
    // Konversi jam saat ini ke WIB (UTC+7)
    const wibHour = (now.getUTCHours() + 7) % 24;
    const targetHour = Number(retention.purge_hour_wib ?? 12);
    const lastPurged = retention.last_purged_at ? new Date(retention.last_purged_at) : null;
    const elapsedHours = lastPurged
      ? (now.getTime() - lastPurged.getTime()) / (1000 * 3600)
      : Infinity;

    let isDue = false;
    if (retention.schedule_mode === 'daily_12') {
      isDue = wibHour >= targetHour && elapsedHours >= 20;
    } else if (retention.schedule_mode === 'weekly') {
      isDue = elapsedHours >= 24 * 7 - 2;
    } else {
      const intervalDays = Math.max(1, Number(retention.custom_interval_days || 7));
      isDue = elapsedHours >= 24 * intervalDays - 2;
    }

    if (!isDue) {
      return { executed: false, reason: 'not_due_yet' };
    }

    const retentionDays = Number(retention.retention_days ?? 30);
    const olderThanIso =
      retentionDays > 0
        ? new Date(now.getTime() - retentionDays * 86400 * 1000).toISOString()
        : null;

    const { data: purgeRes } = await supabaseAdmin.rpc('purge_audit_logs', {
      p_actor_id: null,
      p_older_than: olderThanIso,
      p_ids: null,
      p_mode: 'scheduled_auto_purge',
    });

    return {
      executed: true,
      deletedCount: Number(purgeRes?.deleted_count || 0),
    };
  } catch {
    return { executed: false, reason: 'error_or_unmigrated' };
  }
}

export async function POST(request) {
  const rate = await enforceRateLimit('webhookGas');
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, error: 'Rate limit exceeded' },
      { status: 429 }
    );
  }

  const env = getServerEnv();
  const activeSecret = env.RECAP_ENDPOINT_SECRET || env.GAS_SHARED_SECRET;
  if (!activeSecret) {
    return NextResponse.json(
      { ok: false, error: 'Webhook secret belum dikonfigurasi pada server.' },
      { status: 503 }
    );
  }

  const timestampHeader = request.headers.get('x-webhook-timestamp') || '';
  const signatureHeader = request.headers.get('x-webhook-signature') || '';
  const rawBody = await request.text();

  const reqEpochSec = Number(timestampHeader);
  const nowEpochSec = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(reqEpochSec) || Math.abs(nowEpochSec - reqEpochSec) > 300) {
    return NextResponse.json(
      { ok: false, error: 'Timestamp kedaluwarsa atau tidak valid.' },
      { status: 401 }
    );
  }

  const isSignatureValid = verifyHmacSha256(
    activeSecret,
    `${timestampHeader}.${rawBody}`,
    signatureHeader
  );

  if (!isSignatureValid) {
    return NextResponse.json(
      { ok: false, error: 'Tanda tangan HMAC tidak valid.' },
      { status: 401 }
    );
  }

  let parsedBody = {};
  try {
    parsedBody = rawBody ? JSON.parse(rawBody) : {};
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Payload JSON tidak valid.' },
      { status: 400 }
    );
  }

  const action = String(parsedBody.action || 'recap');

  // Selalu cek apakah jadwal Auto-Delete Audit Log sudah jatuh tempo saat server dibangunkan GAS
  const auditMaintenance = await evaluateScheduledAuditAutoPurge();

  if (action === 'keep_alive' || action === 'audit_auto_purge') {
    return NextResponse.json({
      ok: true,
      serverStatus: 'awake',
      checkedAt: new Date().toISOString(),
      auditMaintenance,
    });
  }

  // Susun teks rekapan formulir untuk dikirim kembali ke Recap.gs -> Gmail Admin
  try {
    const recap = await compileFormRecapSummary({
      rangeModeOverride:
        parsedBody.range_mode === 'weekly' ||
        parsedBody.range_mode === 'monthly' ||
        parsedBody.range_mode === 'custom_days'
          ? parsedBody.range_mode
          : '',
      customDaysOverride: Number(parsedBody.custom_days || 0),
    });

    if (!parsedBody.force && !recap.settings.recap_enabled) {
      return NextResponse.json({
        ok: true,
        shouldSendEmail: false,
        reason: 'Fitur rekapan otomatis sedang dinonaktifkan di halaman Pengaturan.',
        auditMaintenance,
      });
    }

    if (recap.recipients.length === 0) {
      return NextResponse.json({
        ok: true,
        shouldSendEmail: false,
        reason: 'Daftar alamat Gmail Admin penerima belum diisi.',
        auditMaintenance,
      });
    }

    try {
      const supabaseAdmin = createSupabaseAdminClient();
      await supabaseAdmin
        .from('notification_settings')
        .update({ last_recap_at: new Date().toISOString() })
        .eq('id', 1);
    } catch {
      // Abaikan bila tabel belum dimigrasikan
    }

    await recordNotificationLog({
      channel: 'scheduled_recap',
      status: 'sent',
      recipientCount: recap.recipients.length,
      summary: `Rekap ${recap.periodLabel} ditarik oleh GAS Recap.gs (${recap.stats.totalSubmissions} responden)`,
    });

    return NextResponse.json({
      ok: true,
      shouldSendEmail: true,
      recipients: recap.recipients,
      subject: recap.subject,
      body_text: recap.recapText,
      period_label: recap.periodLabel,
      stats: recap.stats,
      auditMaintenance,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Gagal menyusun data rekapan pada server.' },
      { status: 500 }
    );
  }
}
