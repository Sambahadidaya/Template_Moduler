'use client';

import { useState } from 'react';
import { Card } from '@ui/Card';
import { Input } from '@ui/Input';
import { Select } from '@ui/Select';
import { Button } from '@ui/Button';
import { Badge } from '@ui/Badge';
import { Icon } from '@ui/Icon';
import { saveAiProviderConfigAction } from '../../actions/ai-provider.action';

function ProviderEditorCard({ provider, onUpdated, onNotify }) {
  const [form, setForm] = useState({
    id: provider.id,
    display_name: provider.display_name,
    is_enabled: Boolean(provider.is_enabled),
    priority_order: String(provider.priority_order ?? 1),
    default_model: provider.default_model || '',
    models_csv: Array.isArray(provider.available_models)
      ? provider.available_models.join(', ')
      : '',
    base_url: provider.base_url || '',
    provider_params: { ...(provider.provider_params || {}) },
  });
  const [saving, setSaving] = useState(false);

  const setParam = (key, val) => {
    setForm((prev) => ({
      ...prev,
      provider_params: {
        ...prev.provider_params,
        [key]: val,
      },
    }));
  };

  const modelOptions = form.models_csv
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const models = modelOptions.length > 0 ? modelOptions : [form.default_model];
      const res = await saveAiProviderConfigAction({
        id: form.id,
        display_name: form.display_name,
        is_enabled: form.is_enabled,
        priority_order: Number(form.priority_order),
        default_model: form.default_model,
        available_models: models,
        base_url: form.base_url,
        provider_params: form.provider_params,
      });

      if (!res?.ok) {
        onNotify?.('error', `Gagal Menyimpan ${provider.display_name}`, res?.error || 'Error.');
        return;
      }
      onUpdated?.(res.provider);
      onNotify?.('success', `${provider.display_name} Diperbarui`, 'Parameter & prioritas tersimpan.');
    } finally {
      setSaving(false);
    }
  };

  const code = provider.provider_code;

  return (
    <Card
      title={form.display_name}
      subtitle={`Kode Provider: ${code} · Prioritas Failover #${form.priority_order}`}
      action={
        <Badge variant={form.is_enabled ? 'success' : 'neutral'}>
          {form.is_enabled ? 'Aktif' : 'Nonaktif'}
        </Badge>
      }
    >
      <form onSubmit={handleSave} className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex items-center gap-2.5 rounded-md border border-border-subtle bg-surface-muted/50 px-3 py-2">
            <input
              id={`en-${provider.id}`}
              type="checkbox"
              checked={form.is_enabled}
              onChange={(e) => setForm((p) => ({ ...p, is_enabled: e.target.checked }))}
              className="h-4 w-4 accent-accent cursor-pointer"
            />
            <label htmlFor={`en-${provider.id}`} className="text-xs font-semibold text-text-primary cursor-pointer">
              Aktifkan Provider
            </label>
          </div>

          <Input
            label="Urutan Prioritas Failover"
            type="number"
            min={1}
            max={100}
            required
            value={form.priority_order}
            onChange={(e) => setForm((p) => ({ ...p, priority_order: e.target.value }))}
          />

          <Select
            label="Model Aktif Default"
            value={form.default_model}
            options={
              modelOptions.length > 0
                ? modelOptions.map((m) => ({ value: m, label: m }))
                : [{ value: form.default_model, label: form.default_model }]
            }
            onChange={(e) => setForm((p) => ({ ...p, default_model: e.target.value }))}
          />

          <Input
            label="Base URL (HTTPS Only)"
            placeholder="https://..."
            value={form.base_url}
            onChange={(e) => setForm((p) => ({ ...p, base_url: e.target.value }))}
          />
        </div>

        <Input
          label="Daftar Model Tersedia (pisahkan dengan koma)"
          value={form.models_csv}
          onChange={(e) => setForm((p) => ({ ...p, models_csv: e.target.value }))}
        />

        {/* Parameter Dinamis Spesifik Provider */}
        <div className="rounded-md border border-border-subtle bg-surface-muted/40 p-3.5 space-y-3">
          <p className="text-xs font-semibold text-text-primary">
            Parameter Spesifik {form.display_name}
          </p>

          {code === 'openai' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Input
                label="temperature (0 - 2)"
                type="number"
                step="0.05"
                min={0}
                max={2}
                value={form.provider_params.temperature ?? 0.4}
                onChange={(e) => setParam('temperature', Number(e.target.value))}
              />
              <Input
                label="max_completion_tokens"
                type="number"
                min={64}
                max={32768}
                value={form.provider_params.max_completion_tokens ?? 2048}
                onChange={(e) => setParam('max_completion_tokens', Number(e.target.value))}
              />
              <Input
                label="top_p (0 - 1)"
                type="number"
                step="0.05"
                min={0}
                max={1}
                value={form.provider_params.top_p ?? 1}
                onChange={(e) => setParam('top_p', Number(e.target.value))}
              />
              <Input
                label="presence_penalty (-2 - 2)"
                type="number"
                step="0.1"
                min={-2}
                max={2}
                value={form.provider_params.presence_penalty ?? 0}
                onChange={(e) => setParam('presence_penalty', Number(e.target.value))}
              />
              <Input
                label="frequency_penalty (-2 - 2)"
                type="number"
                step="0.1"
                min={-2}
                max={2}
                value={form.provider_params.frequency_penalty ?? 0}
                onChange={(e) => setParam('frequency_penalty', Number(e.target.value))}
              />
              <Select
                label="reasoning_effort (o3/o4)"
                value={form.provider_params.reasoning_effort || 'medium'}
                options={[
                  { value: 'low', label: 'low' },
                  { value: 'medium', label: 'medium' },
                  { value: 'high', label: 'high' },
                ]}
                onChange={(e) => setParam('reasoning_effort', e.target.value)}
              />
            </div>
          )}

          {code === 'gemini' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Input
                label="temperature (0 - 2)"
                type="number"
                step="0.05"
                min={0}
                max={2}
                value={form.provider_params.temperature ?? 0.4}
                onChange={(e) => setParam('temperature', Number(e.target.value))}
              />
              <Input
                label="maxOutputTokens"
                type="number"
                min={64}
                max={32768}
                value={form.provider_params.maxOutputTokens ?? 2048}
                onChange={(e) => setParam('maxOutputTokens', Number(e.target.value))}
              />
              <Input
                label="topP (0 - 1)"
                type="number"
                step="0.05"
                min={0}
                max={1}
                value={form.provider_params.topP ?? 0.95}
                onChange={(e) => setParam('topP', Number(e.target.value))}
              />
              <Input
                label="topK (1 - 100)"
                type="number"
                min={1}
                max={100}
                value={form.provider_params.topK ?? 40}
                onChange={(e) => setParam('topK', Number(e.target.value))}
              />
              <Input
                label="thinkingBudget (Gemini 2.5, 0 = off)"
                type="number"
                min={0}
                max={24576}
                value={form.provider_params.thinkingBudget ?? 0}
                onChange={(e) => setParam('thinkingBudget', Number(e.target.value))}
              />
            </div>
          )}

          {(code === 'anthropic' || code === 'openai_compatible') && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Input
                label="temperature (0 - 2)"
                type="number"
                step="0.05"
                min={0}
                max={2}
                value={form.provider_params.temperature ?? 0.4}
                onChange={(e) => setParam('temperature', Number(e.target.value))}
              />
              <Input
                label="max_tokens"
                type="number"
                min={64}
                max={32768}
                value={form.provider_params.max_tokens ?? 2048}
                onChange={(e) => setParam('max_tokens', Number(e.target.value))}
              />
              <Input
                label="top_p (0 - 1)"
                type="number"
                step="0.05"
                min={0}
                max={1}
                value={form.provider_params.top_p ?? 1}
                onChange={(e) => setParam('top_p', Number(e.target.value))}
              />
            </div>
          )}
        </div>

        <div className="flex justify-end">
          <Button type="submit" size="sm" loading={saving}>
            <Icon name="Save" size={14} />
            <span>Simpan {form.display_name}</span>
          </Button>
        </div>
      </form>
    </Card>
  );
}

export function ProviderConfigPanel({ providers = [], onProvidersChange, onNotify }) {
  const sorted = [...providers].sort(
    (a, b) => Number(a.priority_order || 1) - Number(b.priority_order || 1)
  );

  const handleUpdated = (updatedRow) => {
    onProvidersChange?.(
      providers.map((p) => (p.id === updatedRow.id ? updatedRow : p))
    );
  };

  return (
    <div className="space-y-4">
      <div className="rounded-md border border-border-subtle bg-surface-muted/50 px-4 py-3 text-xs text-text-secondary">
        <strong>Mekanisme Multi-Provider:</strong> Anda dapat mengaktifkan OpenAI dan Google Gemini secara bersamaan. Sistem akan mengeksekusi dari <strong>Urutan Prioritas #1</strong> terlebih dahulu; bila seluruh akun API Key pada provider #1 habis kuota/error, sistem otomatis beralih ke provider #2.
      </div>
      {sorted.map((prov) => (
        <ProviderEditorCard
          key={prov.id}
          provider={prov}
          onUpdated={handleUpdated}
          onNotify={onNotify}
        />
      ))}
    </div>
  );
}
