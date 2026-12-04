'use client';

import { useState } from 'react';
import { Card } from '@ui/Card';
import { Input } from '@ui/Input';
import { Select } from '@ui/Select';
import { Button } from '@ui/Button';
import { Icon } from '@ui/Icon';
import { saveAiBehaviorConfigAction } from '../../actions/ai-config.action';

const LANGUAGE_CHOICES = [
  { code: 'id', label: 'Bahasa Indonesia (id)' },
  { code: 'en', label: 'English (en)' },
  { code: 'jv', label: 'Bahasa Jawa (jv)' },
  { code: 'su', label: 'Bahasa Sunda (su)' },
  { code: 'ms', label: 'Bahasa Melayu (ms)' },
  { code: 'ar', label: 'Arabic (ar)' },
];

export function AiBehaviorConfigPanel({ initialSettings, onSaved, onNotify }) {
  const [form, setForm] = useState({
    system_prompt: initialSettings?.system_prompt || '',
    finance_parser_prompt: initialSettings?.finance_parser_prompt || '',
    data_query_prompt: initialSettings?.data_query_prompt || '',
    max_input_chars: String(initialSettings?.max_input_chars ?? 4000),
    max_output_chars: String(initialSettings?.max_output_chars ?? 8000),
    allowed_input_languages: Array.isArray(initialSettings?.allowed_input_languages)
      ? initialSettings.allowed_input_languages
      : ['id', 'en'],
    output_language: initialSettings?.output_language || 'id',
    response_style: initialSettings?.response_style || 'balanced',
    unauthorized_data_message:
      initialSettings?.unauthorized_data_message ||
      'Anda tidak memiliki akses ke data tersebut.',
  });
  const [saving, setSaving] = useState(false);

  const toggleLanguage = (code) => {
    setForm((prev) => {
      const exists = prev.allowed_input_languages.includes(code);
      const next = exists
        ? prev.allowed_input_languages.filter((l) => l !== code)
        : [...prev.allowed_input_languages, code];
      return {
        ...prev,
        allowed_input_languages: next.length > 0 ? next : ['id'],
      };
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        max_input_chars: Number(form.max_input_chars),
        max_output_chars: Number(form.max_output_chars),
      };
      const res = await saveAiBehaviorConfigAction(payload);
      if (!res?.ok) {
        onNotify?.('error', 'Gagal Menyimpan Config AI', res?.error || 'Periksa isian form.');
        return;
      }
      onSaved?.(payload);
      onNotify?.('success', 'Config AI Tersimpan', 'System prompt, bahasa, dan batas karakter diperbarui.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-4">
      <Card
        title="System Prompt & Instruksi Khusus"
        subtitle="Selalu dibungkus dengan aturan isolasi anti-override di server agar tidak dapat dibajak oleh input pengguna."
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-text-primary">
              System Prompt Global
            </label>
            <textarea
              rows={4}
              required
              value={form.system_prompt}
              onChange={(e) => setForm((p) => ({ ...p, system_prompt: e.target.value }))}
              className="w-full rounded-md border border-border-strong bg-surface-elevated px-3 py-2 text-xs text-text-primary focus:border-accent focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-text-primary">
                Prompt Khusus Data Query Internal
              </label>
              <textarea
                rows={3}
                required
                value={form.data_query_prompt}
                onChange={(e) => setForm((p) => ({ ...p, data_query_prompt: e.target.value }))}
                className="w-full rounded-md border border-border-strong bg-surface-elevated px-3 py-2 text-xs text-text-primary focus:border-accent focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-text-primary">
                Prompt Khusus Parser Transaksi Finance
              </label>
              <textarea
                rows={3}
                required
                value={form.finance_parser_prompt}
                onChange={(e) => setForm((p) => ({ ...p, finance_parser_prompt: e.target.value }))}
                className="w-full rounded-md border border-border-strong bg-surface-elevated px-3 py-2 text-xs text-text-primary focus:border-accent focus:outline-none"
              />
            </div>
          </div>
        </div>
      </Card>

      <Card
        title="Batas Karakter, Bahasa & Gaya Respons"
        subtitle="Kontrol panjang teks dan bahasa komunikasi AI."
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Input
            label="Maks. Karakter Input"
            type="number"
            min={100}
            max={32000}
            required
            value={form.max_input_chars}
            onChange={(e) => setForm((p) => ({ ...p, max_input_chars: e.target.value }))}
          />
          <Input
            label="Maks. Karakter Output"
            type="number"
            min={200}
            max={64000}
            required
            value={form.max_output_chars}
            onChange={(e) => setForm((p) => ({ ...p, max_output_chars: e.target.value }))}
          />
          <Select
            label="Bahasa Output AI"
            value={form.output_language}
            options={[
              { value: 'id', label: 'Bahasa Indonesia (Wajib)' },
              { value: 'en', label: 'English (Wajib)' },
              { value: 'auto', label: 'Otomatis ikuti bahasa user' },
            ]}
            onChange={(e) => setForm((p) => ({ ...p, output_language: e.target.value }))}
          />
          <Select
            label="Gaya Jawaban"
            value={form.response_style}
            options={[
              { value: 'concise', label: 'Ringkas & Padat' },
              { value: 'balanced', label: 'Seimbang (Default)' },
              { value: 'detailed', label: 'Detail & Terstruktur' },
            ]}
            onChange={(e) => setForm((p) => ({ ...p, response_style: e.target.value }))}
          />
        </div>

        <div className="mt-4 space-y-2">
          <label className="block text-xs font-semibold text-text-primary">
            Bahasa Input yang Didukung
          </label>
          <div className="flex flex-wrap gap-2">
            {LANGUAGE_CHOICES.map((lang) => {
              const active = form.allowed_input_languages.includes(lang.code);
              return (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => toggleLanguage(lang.code)}
                  className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'border-accent bg-accent/10 text-accent'
                      : 'border-border-subtle bg-surface-elevated text-text-secondary hover:border-border-strong'
                  }`}
                >
                  {lang.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4">
          <Input
            label="Pesan Penolakan Akses Data (Saat RBAC Menolak)"
            required
            value={form.unauthorized_data_message}
            onChange={(e) =>
              setForm((p) => ({ ...p, unauthorized_data_message: e.target.value }))
            }
          />
        </div>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" loading={saving}>
          <Icon name="Save" size={15} />
          <span>Simpan Config AI</span>
        </Button>
      </div>
    </form>
  );
}
