'use client';

import { useState } from 'react';
import { Card } from '@ui/Card';
import { Input } from '@ui/Input';
import { Select } from '@ui/Select';
import { Button } from '@ui/Button';
import { Badge } from '@ui/Badge';
import { Icon } from '@ui/Icon';
import {
  createAiMcpTokenAction,
  revokeAiMcpTokenAction,
} from '../../actions/ai-mcp.action';

const MCP_TOOL_CHOICES = [
  { id: 'get_finance_summary', label: 'get_finance_summary (Ringkasan Kas/Tanggal)' },
  { id: 'list_finance_transactions', label: 'list_finance_transactions (Daftar Transaksi)' },
  { id: 'get_accounting_summary', label: 'get_accounting_summary (Ringkasan Jurnal & COA)' },
  { id: 'list_forms_summary', label: 'list_forms_summary (Daftar Formulir & Responden)' },
  { id: 'search_faq_knowledge', label: 'search_faq_knowledge (Cari FAQ & Data Mentah)' },
];

export function McpConfigPanel({
  settings,
  mcpTokens = [],
  appBaseUrl = '',
  onTokensChange,
  onNotify,
}) {
  const [form, setForm] = useState({
    token_name: '',
    scope: 'read_only',
    expires_in_days: '90',
    allowed_tools: MCP_TOOL_CHOICES.map((t) => t.id),
  });
  const [creating, setCreating] = useState(false);
  const [revokingId, setRevokingId] = useState(null);
  const [createdPlainToken, setCreatedPlainToken] = useState('');

  const mcpEndpointUrl = `${String(appBaseUrl || '').replace(/\/+$/, '') || 'https://DOMAIN-ANDA'}/api/mcp`;

  const toggleTool = (toolId) => {
    setForm((prev) => {
      const exists = prev.allowed_tools.includes(toolId);
      const next = exists
        ? prev.allowed_tools.filter((t) => t !== toolId)
        : [...prev.allowed_tools, toolId];
      return {
        ...prev,
        allowed_tools: next.length > 0 ? next : [toolId],
      };
    });
  };

  const handleCreateToken = async (e) => {
    e.preventDefault();
    setCreating(true);
    setCreatedPlainToken('');
    try {
      const res = await createAiMcpTokenAction({
        token_name: form.token_name,
        scope: form.scope,
        allowed_tools: form.allowed_tools,
        expires_in_days: form.expires_in_days ? Number(form.expires_in_days) : null,
      });

      if (!res?.ok) {
        onNotify?.('error', 'Gagal Membuat MCP Token', res?.error || 'Error.');
        return;
      }

      setCreatedPlainToken(res.plainTokenOnce || '');
      onTokensChange?.([res.token, ...mcpTokens]);
      setForm((p) => ({ ...p, token_name: '' }));
      onNotify?.(
        'success',
        'MCP Personal Access Token Dibuat',
        'Segera salin token sekarang — token hanya ditampilkan 1 kali.'
      );
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (tokenRow) => {
    setRevokingId(tokenRow.id);
    try {
      const res = await revokeAiMcpTokenAction(tokenRow.id);
      if (!res?.ok) {
        onNotify?.('error', 'Gagal Mencabut Token', res?.error || 'Error.');
        return;
      }
      onTokensChange?.(mcpTokens.filter((t) => t.id !== tokenRow.id));
      onNotify?.('success', 'Token Dicabut', `Token "${tokenRow.token_name}" tidak lagi berlaku.`);
    } finally {
      setRevokingId(null);
    }
  };

  const copyToClipboard = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify?.('success', 'Disalin', `${label} disalin ke clipboard.`);
    } catch {
      onNotify?.('error', 'Gagal Menyalin', 'Silakan salin teks secara manual.');
    }
  };

  const sampleMcpConfig = JSON.stringify(
    {
      mcpServers: {
        webmoduler1: {
          url: mcpEndpointUrl,
          headers: {
            Authorization: `Bearer ${createdPlainToken || 'wbmcp_TEMPEL_TOKEN_ANDA_DI_SINI'}`,
          },
        },
      },
    },
    null,
    2
  );

  return (
    <div className="space-y-4">
      <div className="rounded-md border border-border-subtle bg-surface-muted/50 px-4 py-3 text-xs text-text-secondary flex flex-wrap items-center justify-between gap-2">
        <div>
          <strong>Status Remote MCP Server:</strong>{' '}
          {settings?.route_mcp_enabled ? (
            <Badge variant="success">Aktif ({mcpEndpointUrl})</Badge>
          ) : (
            <Badge variant="warning">
              Nonaktif — Aktifkan sakelar Remote MCP di kartu Config Route terlebih dahulu
            </Badge>
          )}
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => copyToClipboard(mcpEndpointUrl, 'URL Endpoint MCP')}
        >
          <Icon name="Copy" size={13} />
          <span>Salin URL MCP</span>
        </Button>
      </div>

      {createdPlainToken && (
        <Card
          title="Simpan Token MCP Baru Ini Sekarang (Hanya Ditampilkan 1 Kali)"
          subtitle="Demi keamanan, server hanya menyimpan hash SHA-256. Jika hilang, cabut dan buat token baru."
        >
          <div className="flex flex-wrap items-center gap-2 rounded-md border border-accent/40 bg-accent/5 p-3">
            <code className="flex-1 break-all font-mono text-xs text-text-primary">
              {createdPlainToken}
            </code>
            <Button
              size="sm"
              onClick={() => copyToClipboard(createdPlainToken, 'MCP Personal Access Token')}
            >
              <Icon name="Copy" size={13} />
              <span>Salin Token</span>
            </Button>
          </div>
        </Card>
      )}

      <Card
        title="Koneksi Versi Web — Gemini Web, ChatGPT, & Claude Web (OAuth 2.1 + PKCE)"
        subtitle="Mendukung RFC 9728 Protected Resource Discovery, RFC 8414 Authorization Server, & Dynamic Client Registration."
      >
        <ol className="list-decimal space-y-1.5 pl-4 text-xs text-text-secondary">
          <li>
            Pastikan sakelar <strong>Aktifkan Endpoint Remote MCP Server</strong> pada kartu{' '}
            <strong>Config Route</strong> sudah menyala dan perubahan sudah di-deploy.
          </li>
          <li>
            Di Gemini Web / ChatGPT / Claude Web, buka <strong>Connect to an MCP server</strong> lalu masukkan URL:{' '}
            <code className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-text-primary">
              {mcpEndpointUrl}
            </code>
          </li>
          <li>
            Biarkan kolom <strong>OAuth Client ID</strong> dan <strong>Client Secret</strong>{' '}
            <strong>kosong</strong> (karena Dynamic Client Registration aktif otomatis), lalu klik{' '}
            <strong>Next</strong>.
          </li>
          <li>
            Anda akan diarahkan ke halaman persetujuan <code>/mcp-oauth/authorize</code> untuk login & mengizinkan akses sesuai RBAC akun Anda. Token hasil OAuth otomatis muncul di daftar token di bawah agar bisa dicabut kapan saja.
          </li>
        </ol>
      </Card>

      <Card
        title="Buat Personal Access Token (PAT) Remote MCP (Untuk CLI / Desktop)"
        subtitle="Token terikat pada akun admin Anda. ChatGPT/Claude/Gemini yang memakai token ini hanya bisa membaca data yang diizinkan oleh RBAC akun Anda."
      >
        <form onSubmit={handleCreateToken} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input
              label="Nama Klien / Perangkat"
              required
              placeholder="Contoh: ChatGPT Laptop / Gemini CLI"
              value={form.token_name}
              onChange={(e) => setForm((p) => ({ ...p, token_name: e.target.value }))}
            />
            <Select
              label="Scope Izin"
              value={form.scope}
              options={[
                { value: 'read_only', label: 'Read-Only (Direkomendasikan)' },
                { value: 'read_write', label: 'Read & Write (Sesuai RBAC)' },
              ]}
              onChange={(e) => setForm((p) => ({ ...p, scope: e.target.value }))}
            />
            <Input
              label="Masa Berlaku (Hari, kosong = tanpa batas)"
              type="number"
              min={1}
              max={365}
              value={form.expires_in_days}
              onChange={(e) => setForm((p) => ({ ...p, expires_in_days: e.target.value }))}
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-text-primary">
              Tools MCP yang Diizinkan untuk Token Ini
            </label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {MCP_TOOL_CHOICES.map((tool) => {
                const checked = form.allowed_tools.includes(tool.id);
                return (
                  <label
                    key={tool.id}
                    className="flex items-center gap-2 rounded-md border border-border-subtle bg-surface-elevated px-3 py-2 text-xs text-text-primary cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleTool(tool.id)}
                      className="h-3.5 w-3.5 accent-accent"
                    />
                    <span className="truncate">{tool.label}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit" size="sm" loading={creating}>
              <Icon name="KeyRound" size={14} />
              <span>Generate MCP Token</span>
            </Button>
          </div>
        </form>
      </Card>

      <Card
        title="Snippet Konfigurasi untuk ChatGPT / Claude / Gemini MCP Client"
        subtitle="Salin konfigurasi JSON di bawah ini ke pengaturan Remote MCP Client Anda."
        action={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => copyToClipboard(sampleMcpConfig, 'Snippet JSON MCP')}
          >
            <Icon name="Copy" size={13} />
            <span>Salin JSON</span>
          </Button>
        }
      >
        <pre className="overflow-x-auto rounded-md border border-border-subtle bg-surface-muted p-3 text-[11px] font-mono text-text-primary">
          {sampleMcpConfig}
        </pre>
      </Card>

      <Card
        title={`Daftar Token MCP Aktif (${mcpTokens.length})`}
        subtitle="Cabut token kapan saja untuk memutus akses remote secara instan."
      >
        {mcpTokens.length === 0 ? (
          <p className="text-xs text-text-muted py-4 text-center">
            Belum ada token Remote MCP yang dibuat.
          </p>
        ) : (
          <div className="space-y-2.5">
            {mcpTokens.map((t) => (
              <div
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-subtle bg-surface-elevated p-3.5"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-text-primary">{t.token_name}</span>
                    <code className="rounded bg-surface-muted px-1.5 py-0.5 text-[11px] text-text-secondary">
                      {t.token_prefix}...
                    </code>
                    <Badge variant="info">{t.scope}</Badge>
                    <Badge variant={t.is_active ? 'success' : 'neutral'}>
                      {t.is_active ? 'Aktif' : 'Nonaktif'}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-text-muted">
                    Dipakai: <strong>{t.usage_count || 0}x</strong>
                    {t.expires_at ? ` · Kedaluwarsa: ${String(t.expires_at).slice(0, 10)}` : ' · Tanpa kedaluwarsa'}
                  </p>
                </div>

                <Button
                  variant="danger"
                  size="sm"
                  loading={revokingId === t.id}
                  onClick={() => handleRevoke(t)}
                >
                  <Icon name="Trash2" size={13} />
                  <span>Cabut (Revoke)</span>
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
