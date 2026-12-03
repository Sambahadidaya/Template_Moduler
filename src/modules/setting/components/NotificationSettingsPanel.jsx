'use client';

import { useState } from 'react';
import { Card } from '@ui/Card';
import { Button } from '@ui/Button';
import { Input } from '@ui/Input';
import { Select } from '@ui/Select';
import { Badge } from '@ui/Badge';
import { Icon } from '@ui/Icon';
import { Toast } from '@ui/Toast';
import { ResponsiveDataTable } from '@/components/data-display/ResponsiveDataTable';
import { formatDateTimeWIB } from '@/lib/date';
import {
  saveNotificationSettingsAction,
  sendManualRecapToGmailAction,
  sendTestGmailNotificationAction,
} from '../actions/notification.action';

export function NotificationSettingsPanel({
  initialSettings = {},
  forms = [],
  initialLogs = [],
  envStatus = {},
}) {
  const [formState, setFormState] = useState({
    realtime_enabled: Boolean(initialSettings.realtime_enabled),
    recap_enabled: Boolean(initialSettings.recap_enabled),
    emails_text: (initialSettings.recipient_emails || []).join(', '),
    notify_all_forms:
      initialSettings.notify_all_forms !== undefined
        ? Boolean(initialSettings.notify_all_forms)
        : true,
    trigger_form_ids: initialSettings.trigger_form_ids || [],
    subject_template:
      initialSettings.subject_template ||
      '[Notifikasi Formulir] Pendaftaran Baru: {{form_title}}',
    body_template:
      initialSettings.body_template ||
      'Halo Admin,\n\nTerdapat pengisian formulir baru:\n- Formulir: {{form_title}}\n- No. Registrasi: {{submission_number}}\n- Nama Responden: {{respondent_name}}\n- Email: {{respondent_email}}\n- Nominal: {{amount}}\n\nSilakan periksa Antrean Verifikasi pada dashboard.',
    recap_range_mode: initialSettings.recap_range_mode || 'weekly',
    recap_custom_days: String(initialSettings.recap_custom_days ?? 7),
    gas_notify_webhook_override: initialSettings.gas_notify_webhook_override || '',
    gas_recap_webhook_override: initialSettings.gas_recap_webhook_override || '',
  });

  const [logs, setLogs] = useState(initialLogs);
  const [saving, setSaving] = useState(false);
  const [testingRealtime, setTestingRealtime] = useState(false);
  const [sendingRecap, setSendingRecap] = useState(false);
  const [toast, setToast] = useState({ open: false, type: 'success', title: '', message: '' });

  const toggleTriggerForm = (formId) => {
    setFormState((prev) => ({
      ...prev,
      trigger_form_ids: prev.trigger_form_ids.includes(formId)
        ? prev.trigger_form_ids.filter((id) => id !== formId)
        : [...prev.trigger_form_ids, formId],
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const emailList = formState.emails_text
        .split(/[,\n;]/)
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await saveNotificationSettingsAction({
        realtime_enabled: formState.realtime_enabled,
        recap_enabled: formState.recap_enabled,
        recipient_emails: emailList,
        notify_all_forms: formState.notify_all_forms,
        trigger_form_ids: formState.trigger_form_ids,
        subject_template: formState.subject_template,
        body_template: formState.body_template,
        recap_range_mode: formState.recap_range_mode,
        recap_custom_days: Number(formState.recap_custom_days || 7),
        gas_notify_webhook_override: formState.gas_notify_webhook_override.trim(),
        gas_recap_webhook_override: formState.gas_recap_webhook_override.trim(),
      });

      if (!res?.ok) {
        setToast({
          open: true,
          type: 'error',
          title: 'Gagal Menyimpan Pengaturan',
          message: res?.error || 'Periksa format alamat email atau URL webhook.',
        });
        return;
      }

      setToast({
        open: true,
        type: 'success',
        title: 'Pengaturan Gmail & GAS Tersimpan',
        message: 'Konfigurasi webhook notifikasi dan rekapan otomatis telah diperbarui.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSendTestRealtime = async () => {
    setTestingRealtime(true);
    try {
      const res = await sendTestGmailNotificationAction();
      setToast({
        open: true,
        type: res?.ok ? 'success' : 'error',
        title: res?.ok ? 'Tes Notifikasi Terkirim ke GAS' : 'Gagal Mengirim Tes',
        message: res?.ok
          ? 'Periksa kotak masuk Gmail Admin dan baris baru pada Google Sheets Anda.'
          : res?.error,
      });
    } finally {
      setTestingRealtime(false);
    }
  };

  const handleSendRecapNow = async () => {
    setSendingRecap(true);
    try {
      const res = await sendManualRecapToGmailAction();
      if (res?.ok && Array.isArray(res.logs)) {
        setLogs(res.logs);
      }
      setToast({
        open: true,
        type: res?.ok ? 'success' : 'error',
        title: res?.ok ? 'Rekapan Berhasil Dikirim' : 'Gagal Mengirim Rekapan',
        message: res?.ok
          ? 'Ringkasan pendaftar formulir telah dikirim ke Gmail Admin melalui GAS.'
          : res?.error,
      });
    } finally {
      setSendingRecap(false);
    }
  };

  const logColumns = [
    {
      key: 'created_at',
      header: 'Waktu (WIB)',
      render: (r) => (
        <span className="font-mono text-[11px] text-text-secondary">
          {formatDateTimeWIB(r.created_at)}
        </span>
      ),
    },
    {
      key: 'channel',
      header: 'Jalur Webhook',
      render: (r) => <Badge variant="neutral">{r.channel}</Badge>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <Badge
          variant={
            r.status === 'sent'
              ? 'success'
              : r.status === 'failed'
                ? 'danger'
                : 'neutral'
          }
        >
          {String(r.status).toUpperCase()}
        </Badge>
      ),
    },
    { key: 'recipient_count', header: 'Penerima', align: 'center' },
    {
      key: 'summary',
      header: 'Ringkasan / Pesan',
      render: (r) => (
        <div>
          <p className="text-xs text-text-primary">{r.summary}</p>
          {r.error_detail && (
            <p className="text-[11px] text-danger">{r.error_detail}</p>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Status Koneksi Environment Server */}
      <Card
        title="Status Integrasi Multi-Webhook Google Apps Script (GAS)"
        subtitle="Kode siap pakai tersedia di docs/appscript/Notify.gs & docs/appscript/Recap.gs (panduan di docs/runbooks/gas-gmail-setup.md)"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          <div className="rounded-md border border-border-subtle bg-surface-muted p-3">
            <p className="text-text-muted">Webhook 1 (Notify.gs)</p>
            <div className="mt-1.5">
              <Badge variant={envStatus.hasNotifyUrlEnv || formState.gas_notify_webhook_override ? 'success' : 'neutral'}>
                {envStatus.hasNotifyUrlEnv || formState.gas_notify_webhook_override
                  ? 'Terkonfigurasi'
                  : 'Belum Diisi'}
              </Badge>
            </div>
          </div>
          <div className="rounded-md border border-border-subtle bg-surface-muted p-3">
            <p className="text-text-muted">Webhook 2 (Recap.gs)</p>
            <div className="mt-1.5">
              <Badge variant={envStatus.hasRecapUrlEnv || formState.gas_recap_webhook_override ? 'success' : 'neutral'}>
                {envStatus.hasRecapUrlEnv || formState.gas_recap_webhook_override
                  ? 'Terkonfigurasi'
                  : 'Mode Pull Aktif'}
              </Badge>
            </div>
          </div>
          <div className="rounded-md border border-border-subtle bg-surface-muted p-3">
            <p className="text-text-muted">GAS_SHARED_SECRET</p>
            <div className="mt-1.5">
              <Badge variant={envStatus.hasGasSecretEnv ? 'primary' : 'neutral'}>
                {envStatus.hasGasSecretEnv ? 'Aktif di .env' : 'Fallback Signing Secret'}
              </Badge>
            </div>
          </div>
          <div className="rounded-md border border-border-subtle bg-surface-muted p-3">
            <p className="text-text-muted">RECAP_ENDPOINT_SECRET</p>
            <div className="mt-1.5">
              <Badge variant={envStatus.hasRecapEndpointSecretEnv ? 'primary' : 'neutral'}>
                {envStatus.hasRecapEndpointSecretEnv ? 'Aktif di .env' : 'Wajib Diisi untuk Pull'}
              </Badge>
            </div>
          </div>
        </div>

        <div className="mt-3 rounded-md border border-border-subtle bg-surface px-3 py-2 text-xs">
          <span className="text-text-muted">Endpoint Target untuk ditembak oleh Recap.gs (Keep-Alive & Rekapan): </span>
          <code className="font-mono font-semibold text-accent">{envStatus.recapEndpointUrl}</code>
        </div>
      </Card>

      <form onSubmit={handleSave} className="space-y-5">
        <Card
          title="1. Penerima Gmail Admin & Koneksi URL Web App Apps Script"
          subtitle="Pisahkan dengan tanda koma jika ingin mengirim ke lebih dari satu alamat Gmail Admin"
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={testingRealtime}
                onClick={handleSendTestRealtime}
              >
                <Icon name="Send" size={13} />
                <span>Kirim Tes Notifikasi</span>
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={sendingRecap}
                onClick={handleSendRecapNow}
              >
                <Icon name="Mail" size={13} />
                <span>Kirim Rekapan Sekarang</span>
              </Button>
              <Button type="submit" size="sm" loading={saving}>
                <Icon name="Save" size={13} />
                <span>Simpan Pengaturan</span>
              </Button>
            </div>
          }
        >
          <div className="space-y-4">
            <Input
              label="Daftar Alamat Gmail Admin Penerima"
              placeholder="admin1@gmail.com, bendahara@gmail.com"
              hint="Seluruh notifikasi pendaftar baru dan rekapan mingguan/bulanan akan dikirim ke alamat ini"
              value={formState.emails_text}
              onChange={(e) =>
                setFormState((p) => ({ ...p, emails_text: e.target.value }))
              }
            />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="URL Web App Notify.gs (Opsional Override .env)"
                placeholder="https://script.google.com/macros/s/.../exec"
                hint="Kosongkan jika sudah diatur melalui GAS_NOTIFY_WEBHOOK_URL di .env"
                value={formState.gas_notify_webhook_override}
                onChange={(e) =>
                  setFormState((p) => ({
                    ...p,
                    gas_notify_webhook_override: e.target.value,
                  }))
                }
              />
              <Input
                label="URL Web App Recap.gs (Opsional Override .env)"
                placeholder="https://script.google.com/macros/s/.../exec"
                hint="Kosongkan jika sudah diatur melalui GAS_RECAP_WEBHOOK_URL di .env"
                value={formState.gas_recap_webhook_override}
                onChange={(e) =>
                  setFormState((p) => ({
                    ...p,
                    gas_recap_webhook_override: e.target.value,
                  }))
                }
              />
            </div>
          </div>
        </Card>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Panel Notif Realtime */}
          <Card
            title="2. Notifikasi Gmail Otomatis saat Formulir Diisi"
            subtitle="Terkirim otomatis melalui Notify.gs di Google Sheets saat responden mengirim data baru"
            className="lg:col-span-7"
          >
            <div className="space-y-4">
              <label className="flex items-center gap-2.5 text-xs font-semibold text-text-primary cursor-pointer">
                <input
                  type="checkbox"
                  checked={formState.realtime_enabled}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, realtime_enabled: e.target.checked }))
                  }
                  className="h-4 w-4 accent-accent"
                />
                <span>Aktifkan pengiriman Gmail otomatis setiap ada responden baru</span>
              </label>

              <div className="space-y-2 rounded-md border border-border-subtle bg-surface-muted p-3">
                <label className="flex items-center gap-2 text-xs font-medium text-text-primary cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formState.notify_all_forms}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, notify_all_forms: e.target.checked }))
                    }
                    className="h-4 w-4 accent-accent"
                  />
                  <span>Pantau Semua Formulir Publik</span>
                </label>

                {!formState.notify_all_forms && (
                  <div className="pt-2 space-y-1.5">
                    <p className="text-[11px] font-semibold text-text-secondary">
                      Pilih Formulir Spesifik yang Memicu Email (misal Formulir A saja):
                    </p>
                    {forms.length === 0 ? (
                      <p className="text-xs text-text-muted">Belum ada formulir yang dibuat.</p>
                    ) : (
                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        {forms.map((f) => (
                          <label
                            key={f.id}
                            className="flex items-center gap-2 rounded border border-border-subtle bg-surface px-2.5 py-1.5 text-xs cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={formState.trigger_form_ids.includes(f.id)}
                              onChange={() => toggleTriggerForm(f.id)}
                              className="h-3.5 w-3.5 accent-accent"
                            />
                            <span className="truncate text-text-primary">{f.title}</span>
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <Input
                label="Template Subjek Email"
                value={formState.subject_template}
                hint="Variabel tersedia: {{form_title}}, {{submission_number}}, {{respondent_name}}, {{amount}}"
                onChange={(e) =>
                  setFormState((p) => ({ ...p, subject_template: e.target.value }))
                }
              />

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-text-secondary">
                  Template Isi Pesan Gmail
                </label>
                <textarea
                  rows={5}
                  value={formState.body_template}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, body_template: e.target.value }))
                  }
                  className="w-full rounded-lg border border-border-strong bg-surface p-3 font-mono text-xs text-text-primary focus:border-accent focus:outline-none"
                />
              </div>
            </div>
          </Card>

          {/* Panel Rekapan Otomatis */}
          <Card
            title="3. Rekapan Otomatis & Server Keep-Alive (Recap.gs)"
            subtitle="Recap.gs menembak website agar server hidup, menyusun teks rekap, lalu mengirim ke Gmail Admin"
            className="lg:col-span-5"
          >
            <div className="space-y-4">
              <label className="flex items-center gap-2.5 text-xs font-semibold text-text-primary cursor-pointer">
                <input
                  type="checkbox"
                  checked={formState.recap_enabled}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, recap_enabled: e.target.checked }))
                  }
                  className="h-4 w-4 accent-accent"
                />
                <span>Aktifkan pengiriman Rekapan Pendaftar Otomatis</span>
              </label>

              <Select
                label="Cakupan Periode Rekapan"
                value={formState.recap_range_mode}
                options={[
                  { value: 'weekly', label: 'Seminggu Terakhir (7 Hari)' },
                  { value: 'monthly', label: 'Sebulan Terakhir (30 Hari)' },
                  { value: 'custom_days', label: 'Custom Rentang Hari' },
                ]}
                onChange={(e) =>
                  setFormState((p) => ({ ...p, recap_range_mode: e.target.value }))
                }
              />

              {formState.recap_range_mode === 'custom_days' && (
                <Input
                  label="Jumlah Hari ke Belakang (Custom)"
                  type="number"
                  min={1}
                  max={365}
                  value={formState.recap_custom_days}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, recap_custom_days: e.target.value }))
                  }
                />
              )}

              <div className="rounded-md border border-border-subtle bg-surface-muted p-3 text-xs text-text-secondary space-y-1.5 leading-relaxed">
                <p className="font-semibold text-text-primary">Cara Kerja Alur Rekap Otomatis:</p>
                <ol className="list-decimal pl-4 space-y-1">
                  <li>Trigger waktu pada file <code>Recap.gs</code> menembak endpoint website ini secara berkala agar server tetap menyala.</li>
                  <li>Saat jadwal rekap tiba, website menghitung pendaftar Valid & Pending sesuai periode di atas lalu mengirim teks rekapan kembali ke <code>Recap.gs</code>.</li>
                  <li><code>Recap.gs</code> meneruskan teks rekapan langsung ke seluruh alamat Gmail Admin.</li>
                </ol>
              </div>
            </div>
          </Card>
        </div>
      </form>

      <Card
        title="Riwayat Pengiriman Webhook Gmail"
        subtitle="40 catatan aktivitas pengiriman terakhir ke Google Apps Script"
      >
        <ResponsiveDataTable
          columns={logColumns}
          rows={logs}
          emptyMessage="Belum ada riwayat pengiriman notifikasi Gmail."
        />
      </Card>

      <Toast
        open={toast.open}
        type={toast.type}
        title={toast.title}
        message={toast.message}
        onClose={() => setToast((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}
