'use client';

import { useState } from 'react';
import { Card } from '@ui/Card';
import { Input } from '@ui/Input';
import { Select } from '@ui/Select';
import { Button } from '@ui/Button';
import { Badge } from '@ui/Badge';
import { Icon } from '@ui/Icon';
import {
  createAiApiKeyAction,
  deleteAiApiKeyAction,
  resetApiKeyCooldownAction,
  testAiApiKeyConnectionAction,
  updateAiApiKeyAction,
} from '../../actions/ai-apikey.action';

export function ApiKeyConfigPanel({
  providers = [],
  apiKeys = [],
  onApiKeysChange,
  onNotify,
}) {
  const [form, setForm] = useState({
    provider_id: providers[0]?.id || '',
    account_label: '',
    api_key: '',
    priority_order: '1',
    daily_token_limit: '',
    monthly_token_limit: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [testingId, setTestingId] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const handleAddKey = async (e) => {
    e.preventDefault();
    const prov = providers.find((p) => p.id === form.provider_id);
    if (!prov) {
      onNotify?.('error', 'Provider Tidak Valid', 'Pilih provider terlebih dahulu.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await createAiApiKeyAction({
        provider_id: prov.id,
        provider_code: prov.provider_code,
        account_label: form.account_label,
        api_key: form.api_key,
        priority_order: Number(form.priority_order || 1),
        is_active: true,
        daily_token_limit: form.daily_token_limit ? Number(form.daily_token_limit) : null,
        monthly_token_limit: form.monthly_token_limit ? Number(form.monthly_token_limit) : null,
      });

      if (!res?.ok) {
        onNotify?.('error', 'Gagal Menambah API Key', res?.error || 'Error.');
        return;
      }

      onApiKeysChange?.([...apiKeys, res.apiKey]);
      setForm((p) => ({
        ...p,
        account_label: '',
        api_key: '',
        priority_order: String(Number(p.priority_order || 1) + 1),
      }));
      onNotify?.('success', 'API Key Terenkripsi Tersimpan', `Akun "${res.apiKey.account_label}" siap digunakan.`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (keyRow) => {
    setBusyId(keyRow.id);
    try {
      const res = await updateAiApiKeyAction({
        id: keyRow.id,
        account_label: keyRow.account_label,
        priority_order: keyRow.priority_order,
        is_active: !keyRow.is_active,
        daily_token_limit: keyRow.daily_token_limit,
        monthly_token_limit: keyRow.monthly_token_limit,
      });
      if (!res?.ok) {
        onNotify?.('error', 'Gagal Mengubah Status', res?.error || 'Error.');
        return;
      }
      onApiKeysChange?.(apiKeys.map((k) => (k.id === keyRow.id ? res.apiKey : k)));
    } finally {
      setBusyId(null);
    }
  };

  const handleMovePriority = async (keyRow, delta) => {
    const nextPriority = Math.max(1, Math.min(100, Number(keyRow.priority_order || 1) + delta));
    setBusyId(keyRow.id);
    try {
      const res = await updateAiApiKeyAction({
        id: keyRow.id,
        account_label: keyRow.account_label,
        priority_order: nextPriority,
        is_active: keyRow.is_active,
        daily_token_limit: keyRow.daily_token_limit,
        monthly_token_limit: keyRow.monthly_token_limit,
      });
      if (res?.ok) {
        onApiKeysChange?.(apiKeys.map((k) => (k.id === keyRow.id ? res.apiKey : k)));
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleTest = async (keyRow) => {
    setTestingId(keyRow.id);
    try {
      const res = await testAiApiKeyConnectionAction(keyRow.id);
      if (!res?.ok) {
        onNotify?.('error', `Uji Koneksi Gagal (${keyRow.account_label})`, res?.error || 'Gagal.');
        return;
      }
      onNotify?.('success', `Koneksi OK (${keyRow.account_label})`, res.message);
    } finally {
      setTestingId(null);
    }
  };

  const handleResetCooldown = async (keyRow) => {
    setBusyId(keyRow.id);
    try {
      const res = await resetApiKeyCooldownAction(keyRow.id);
      if (res?.ok) {
        onApiKeysChange?.(
          apiKeys.map((k) =>
            k.id === keyRow.id
              ? { ...k, cooldown_until: null, last_error_code: null, last_error_message: null }
              : k
          )
        );
        onNotify?.('success', 'Cooldown Direset', `Akun "${keyRow.account_label}" aktif kembali.`);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (keyRow) => {
    setBusyId(keyRow.id);
    try {
      const res = await deleteAiApiKeyAction(keyRow.id);
      if (!res?.ok) {
        onNotify?.('error', 'Gagal Menghapus', res?.error || 'Error.');
        return;
      }
      onApiKeysChange?.(apiKeys.filter((k) => k.id !== keyRow.id));
      onNotify?.('success', 'Akun API Key Dihapus', `Akun "${keyRow.account_label}" telah dihapus.`);
    } finally {
      setBusyId(null);
    }
  };

  const sortedKeys = [...apiKeys].sort((a, b) => {
    if (a.provider_code !== b.provider_code) {
      return a.provider_code.localeCompare(b.provider_code);
    }
    return Number(a.priority_order || 1) - Number(b.priority_order || 1);
  });

  const nowMs = Date.now();

  return (
    <div className="space-y-4">
      <Card
        title="Tambah Akun API Key Baru (Multi-Akun Failover)"
        subtitle="Seluruh API Key dienkripsi dengan AES-256-GCM sebelum disimpan. Anda dapat menambahkan 2+ akun OpenAI dan 2+ akun Gemini dengan urutan prioritas failover."
      >
        <form onSubmit={handleAddKey} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Select
              label="Provider AI"
              value={form.provider_id}
              options={providers.map((p) => ({
                value: p.id,
                label: `${p.display_name} (${p.provider_code})`,
              }))}
              onChange={(e) => setForm((p) => ({ ...p, provider_id: e.target.value }))}
            />
            <Input
              label="Label Akun (contoh: OpenAI Akun 1)"
              required
              placeholder="OpenAI Utama / Gemini Cadangan 2"
              value={form.account_label}
              onChange={(e) => setForm((p) => ({ ...p, account_label: e.target.value }))}
            />
            <Input
              label="Urutan Prioritas (1 = Utama)"
              type="number"
              min={1}
              max={100}
              required
              value={form.priority_order}
              onChange={(e) => setForm((p) => ({ ...p, priority_order: e.target.value }))}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input
              label="API Key (Terenkripsi AES-256-GCM)"
              type="password"
              required
              placeholder="sk-... / AIza..."
              value={form.api_key}
              onChange={(e) => setForm((p) => ({ ...p, api_key: e.target.value }))}
            />
            <Input
              label="Limit Token Harian (Opsional)"
              type="number"
              min={1000}
              placeholder="Contoh: 200000"
              value={form.daily_token_limit}
              onChange={(e) => setForm((p) => ({ ...p, daily_token_limit: e.target.value }))}
            />
            <Input
              label="Limit Token Bulanan (Opsional)"
              type="number"
              min={1000}
              placeholder="Contoh: 5000000"
              value={form.monthly_token_limit}
              onChange={(e) => setForm((p) => ({ ...p, monthly_token_limit: e.target.value }))}
            />
          </div>

          <div className="flex justify-end">
            <Button type="submit" size="sm" loading={submitting}>
              <Icon name="Plus" size={14} />
              <span>Simpan Akun API Key</span>
            </Button>
          </div>
        </form>
      </Card>

      <Card
        title={`Daftar Akun API Key Terdaftar (${sortedKeys.length})`}
        subtitle="Sistem selalu mencoba dari Prioritas #1. Bila kuota habis (429/402), akun masuk cooldown sementara dan otomatis beralih ke akun urutan berikutnya."
      >
        {sortedKeys.length === 0 ? (
          <p className="text-xs text-text-muted py-4 text-center">
            Belum ada akun API Key yang didaftarkan. Tambahkan minimal 1 API Key OpenAI atau Gemini di atas.
          </p>
        ) : (
          <div className="space-y-2.5">
            {sortedKeys.map((k) => {
              const isCooldown =
                k.cooldown_until && new Date(k.cooldown_until).getTime() > nowMs;
              return (
                <div
                  key={k.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-subtle bg-surface-elevated p-3.5"
                >
                  <div className="space-y-1 min-w-[220px]">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="neutral">#{k.priority_order}</Badge>
                      <Badge variant="info">{k.provider_code}</Badge>
                      <span className="text-xs font-semibold text-text-primary">
                        {k.account_label}
                      </span>
                      <code className="rounded bg-surface-muted px-1.5 py-0.5 text-[11px] text-text-secondary">
                        {k.key_hint}
                      </code>
                      {!k.is_active && <Badge variant="neutral">Nonaktif</Badge>}
                      {k.is_active && isCooldown && <Badge variant="warning">Cooldown Kuota</Badge>}
                      {k.is_active && !isCooldown && <Badge variant="success">Siap</Badge>}
                    </div>
                    <p className="text-[11px] text-text-muted">
                      Total Req: <strong>{k.total_requests || 0}</strong> · Total Token:{' '}
                      <strong>{Number(k.total_tokens_used || 0).toLocaleString('id-ID')}</strong>
                      {k.last_error_code ? ` · Error Terakhir: ${k.last_error_code}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={busyId === k.id}
                      onClick={() => handleMovePriority(k, -1)}
                      title="Naikkan Prioritas"
                    >
                      <Icon name="ArrowUp" size={13} />
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={busyId === k.id}
                      onClick={() => handleMovePriority(k, 1)}
                      title="Turunkan Prioritas"
                    >
                      <Icon name="ArrowDown" size={13} />
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={testingId === k.id}
                      onClick={() => handleTest(k)}
                    >
                      <Icon name="Zap" size={13} />
                      <span>Test</span>
                    </Button>
                    {isCooldown && (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={busyId === k.id}
                        onClick={() => handleResetCooldown(k)}
                      >
                        <Icon name="RotateCcw" size={13} />
                        <span>Reset Cooldown</span>
                      </Button>
                    )}
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={busyId === k.id}
                      onClick={() => handleToggleActive(k)}
                    >
                      <span>{k.is_active ? 'Nonaktifkan' : 'Aktifkan'}</span>
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={busyId === k.id}
                      onClick={() => handleDelete(k)}
                    >
                      <Icon name="Trash2" size={13} />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
