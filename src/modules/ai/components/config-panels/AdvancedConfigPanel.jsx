'use client';

import { useState } from 'react';
import { Card } from '@ui/Card';
import { Input } from '@ui/Input';
import { Select } from '@ui/Select';
import { Button } from '@ui/Button';
import { Icon } from '@ui/Icon';
import { saveAiAdvancedConfigAction } from '../../actions/ai-config.action';

export function AdvancedConfigPanel({ initialSettings, onSaved, onNotify }) {
  const [form, setForm] = useState({
    rate_limit_per_minute: String(initialSettings?.rate_limit_per_minute ?? 20),
    global_rate_limit_per_minute: String(initialSettings?.global_rate_limit_per_minute ?? 120),
    request_timeout_ms: String(initialSettings?.request_timeout_ms ?? 30000),
    max_failover_attempts: String(initialSettings?.max_failover_attempts ?? 5),
    quota_cooldown_minutes: String(initialSettings?.quota_cooldown_minutes ?? 15),
    context_window_messages: String(initialSettings?.context_window_messages ?? 10),
    history_retention_days: String(initialSettings?.history_retention_days ?? 90),
    enable_prompt_guard: initialSettings?.enable_prompt_guard !== false,
    prompt_guard_mode: initialSettings?.prompt_guard_mode || 'block',
    enable_output_secret_redaction: initialSettings?.enable_output_secret_redaction !== false,
    log_full_payload: initialSettings?.log_full_payload !== false,
  });
  const [saving, setSaving] = useState(false);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        rate_limit_per_minute: Number(form.rate_limit_per_minute),
        global_rate_limit_per_minute: Number(form.global_rate_limit_per_minute),
        request_timeout_ms: Number(form.request_timeout_ms),
        max_failover_attempts: Number(form.max_failover_attempts),
        quota_cooldown_minutes: Number(form.quota_cooldown_minutes),
        context_window_messages: Number(form.context_window_messages),
        history_retention_days: Number(form.history_retention_days),
        enable_prompt_guard: Boolean(form.enable_prompt_guard),
        prompt_guard_mode: form.prompt_guard_mode,
        enable_output_secret_redaction: Boolean(form.enable_output_secret_redaction),
        log_full_payload: Boolean(form.log_full_payload),
      };

      const res = await saveAiAdvancedConfigAction(payload);
      if (!res?.ok) {
        onNotify?.('error', 'Gagal Menyimpan Config Advanced', res?.error || 'Error.');
        return;
      }
      onSaved?.(payload);
      onNotify?.('success', 'Config Advanced & Keamanan Tersimpan', 'Rate limit, failover, dan AI Guard diperbarui.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-4">
      <Card
        title="Rate Limit, Failover & Performa (Serverless Safe)"
        subtitle="Menggunakan sliding-window PostgreSQL agar akurat dan konsisten pada Vercel Serverless."
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Input
            label="rate_limit_per_minute (Per Admin)"
            type="number"
            min={1}
            max={300}
            required
            value={form.rate_limit_per_minute}
            onChange={(e) => setForm((p) => ({ ...p, rate_limit_per_minute: e.target.value }))}
          />
          <Input
            label="Global Rate Limit / Menit"
            type="number"
            min={5}
            max={2000}
            required
            value={form.global_rate_limit_per_minute}
            onChange={(e) =>
              setForm((p) => ({ ...p, global_rate_limit_per_minute: e.target.value }))
            }
          />
          <Input
            label="Timeout Request (ms)"
            type="number"
            min={3000}
            max={60000}
            required
            value={form.request_timeout_ms}
            onChange={(e) => setForm((p) => ({ ...p, request_timeout_ms: e.target.value }))}
          />
          <Input
            label="Maks. Percobaan Failover"
            type="number"
            min={1}
            max={20}
            required
            value={form.max_failover_attempts}
            onChange={(e) => setForm((p) => ({ ...p, max_failover_attempts: e.target.value }))}
          />
          <Input
            label="Cooldown Akun Kuota Habis (Menit)"
            type="number"
            min={1}
            max={1440}
            required
            value={form.quota_cooldown_minutes}
            onChange={(e) => setForm((p) => ({ ...p, quota_cooldown_minutes: e.target.value }))}
          />
          <Input
            label="Context Window (Jumlah Pesan)"
            type="number"
            min={0}
            max={40}
            required
            value={form.context_window_messages}
            onChange={(e) =>
              setForm((p) => ({ ...p, context_window_messages: e.target.value }))
            }
          />
          <Input
            label="Retensi Riwayat AI (Hari)"
            type="number"
            min={1}
            max={3650}
            required
            value={form.history_retention_days}
            onChange={(e) =>
              setForm((p) => ({ ...p, history_retention_days: e.target.value }))
            }
          />
        </div>
      </Card>

      <Card
        title="Lapisan Keamanan AI (Defense-in-Depth — OWASP LLM Top 10)"
        subtitle="Mencegah prompt injection, jailbreak, ekstraksi system prompt, dan kebocoran kredensial di output AI."
      >
        <div className="space-y-3.5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="flex items-start justify-between gap-3 rounded-lg border border-border-subtle bg-surface-elevated p-3.5 cursor-pointer">
              <div>
                <p className="text-xs font-semibold text-text-primary">
                  Aktifkan Anti-Prompt Injection & Jailbreak Guard
                </p>
                <p className="mt-0.5 text-xs text-text-muted">
                  Memindai pola override instruksi, permintaan system prompt, credential fishing, dan SQL/delimiter spoofing sebelum mencapai LLM.
                </p>
              </div>
              <input
                type="checkbox"
                checked={form.enable_prompt_guard}
                onChange={(e) =>
                  setForm((p) => ({ ...p, enable_prompt_guard: e.target.checked }))
                }
                className="mt-1 h-4 w-4 accent-accent shrink-0"
              />
            </label>

            <Select
              label="Tindakan Saat Terdeteksi Prompt Injection"
              value={form.prompt_guard_mode}
              options={[
                { value: 'block', label: 'Blokir Permintaan & Catat ke Audit Log (Direkomendasikan)' },
                { value: 'sanitize_and_warn', label: 'Netralkan Pola Berbahaya & Lanjutkan' },
              ]}
              onChange={(e) => setForm((p) => ({ ...p, prompt_guard_mode: e.target.value }))}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="flex items-start justify-between gap-3 rounded-lg border border-border-subtle bg-surface-elevated p-3.5 cursor-pointer">
              <div>
                <p className="text-xs font-semibold text-text-primary">
                  Redaksi Otomatis Secret/Token di Output AI
                </p>
                <p className="mt-0.5 text-xs text-text-muted">
                  Menyensor pola API Key, JWT, atau MCP Token apabila tidak sengaja muncul dalam jawaban LLM.
                </p>
              </div>
              <input
                type="checkbox"
                checked={form.enable_output_secret_redaction}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    enable_output_secret_redaction: e.target.checked,
                  }))
                }
                className="mt-1 h-4 w-4 accent-accent shrink-0"
              />
            </label>

            <label className="flex items-start justify-between gap-3 rounded-lg border border-border-subtle bg-surface-elevated p-3.5 cursor-pointer">
              <div>
                <p className="text-xs font-semibold text-text-primary">
                  Simpan Pertanyaan & Jawaban Lengkap di Riwayat
                </p>
                <p className="mt-0.5 text-xs text-text-muted">
                  Jika dimatikan, hanya 200 karakter pertama yang disimpan pada tabel riwayat.
                </p>
              </div>
              <input
                type="checkbox"
                checked={form.log_full_payload}
                onChange={(e) =>
                  setForm((p) => ({ ...p, log_full_payload: e.target.checked }))
                }
                className="mt-1 h-4 w-4 accent-accent shrink-0"
              />
            </label>
          </div>
        </div>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" loading={saving}>
          <Icon name="Save" size={15} />
          <span>Simpan Config Advanced</span>
        </Button>
      </div>
    </form>
  );
}
