'use client';

import { useState } from 'react';
import { Card } from '@ui/Card';
import { Button } from '@ui/Button';
import { Badge } from '@ui/Badge';
import { Icon } from '@ui/Icon';
import { approveMcpOAuthConsentAction } from '../actions/ai-mcp-oauth.action';

export function McpOAuthConsentCard({
  adminName,
  adminRole,
  clientId,
  clientName,
  redirectUri,
  state,
  codeChallenge,
  codeChallengeMethod,
  scope,
  availableTools = [],
}) {
  const [selectedTools, setSelectedTools] = useState(
    availableTools.map((t) => t.name)
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const toggleTool = (name) => {
    setSelectedTools((prev) => {
      const exists = prev.includes(name);
      const next = exists ? prev.filter((x) => x !== name) : [...prev, name];
      return next.length > 0 ? next : [name];
    });
  };

  const handleApprove = async () => {
    setSubmitting(true);
    setErrorMsg('');
    try {
      const res = await approveMcpOAuthConsentAction({
        client_id: clientId,
        client_name: clientName,
        redirect_uri: redirectUri,
        state,
        code_challenge: codeChallenge,
        code_challenge_method: codeChallengeMethod,
        scope,
        allowed_tools: selectedTools,
      });

      if (!res?.ok) {
        setErrorMsg(res?.error || 'Gagal menyetujui otorisasi MCP.');
        return;
      }

      window.location.href = res.redirectUrl;
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeny = () => {
    try {
      const target = new URL(redirectUri);
      target.searchParams.set('error', 'access_denied');
      target.searchParams.set('error_description', 'Admin menolak koneksi MCP.');
      if (state) target.searchParams.set('state', state);
      window.location.href = target.toString();
    } catch {
      window.location.href = '/ai/config';
    }
  };

  let redirectHost = redirectUri;
  try {
    redirectHost = new URL(redirectUri).hostname;
  } catch {
    // Biarkan asli
  }

  return (
    <Card
      title="Otorisasi Koneksi Remote MCP"
      subtitle="Aplikasi AI eksternal meminta izin membaca data sesuai hak akses RBAC akun Anda."
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-lg border border-border-subtle bg-surface-muted/40 p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-text-muted">Klien Meminta Akses</span>
            <strong className="text-text-primary">{clientName || redirectHost}</strong>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-text-muted">Domain Callback</span>
            <code className="rounded bg-surface-elevated px-1.5 py-0.5 text-[11px] text-text-secondary">
              {redirectHost}
            </code>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-text-muted">Akun Admin Terhubung</span>
            <div className="flex items-center gap-1.5">
              <strong className="text-text-primary">{adminName}</strong>
              <Badge variant="info">{adminRole}</Badge>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <p className="font-semibold text-text-primary">
            Tools MCP yang Diizinkan (Sesuai RBAC Akun Anda):
          </p>
          <div className="space-y-1.5">
            {availableTools.map((tool) => {
              const checked = selectedTools.includes(tool.name);
              return (
                <label
                  key={tool.name}
                  className="flex items-start gap-2.5 rounded-md border border-border-subtle bg-surface-elevated p-2.5 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleTool(tool.name)}
                    className="mt-0.5 h-3.5 w-3.5 accent-accent"
                  />
                  <div>
                    <p className="font-mono font-semibold text-text-primary">{tool.name}</p>
                    <p className="text-[11px] text-text-muted">{tool.description}</p>
                  </div>
                </label>
              );
            })}
          </div>
        </div>

        <div className="rounded-md border border-border-subtle bg-surface-muted/30 p-3 text-[11px] text-text-secondary">
          <Icon name="ShieldCheck" size={13} className="inline mr-1 text-accent" />
          Token akses akan tercatat di <strong>/ai/config → Config MCP</strong> dan dapat Anda cabut (Revoke) kapan saja.
        </div>

        {errorMsg && <p className="text-xs font-medium text-danger">{errorMsg}</p>}

        <div className="flex items-center justify-end gap-2 pt-2">
          <Button variant="secondary" size="sm" onClick={handleDeny} disabled={submitting}>
            Tolak
          </Button>
          <Button size="sm" loading={submitting} onClick={handleApprove}>
            <Icon name="Check" size={14} />
            <span>Izinkan Koneksi MCP</span>
          </Button>
        </div>
      </div>
    </Card>
  );
}
