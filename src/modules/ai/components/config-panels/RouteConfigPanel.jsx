'use client';

import { useState } from 'react';
import { Card } from '@ui/Card';
import { Button } from '@ui/Button';
import { Icon } from '@ui/Icon';
import { Badge } from '@ui/Badge';
import { saveAiRouteConfigAction } from '../../actions/ai-config.action';

function ToggleRow({ title, description, checked, onChange, badgeText }) {
  return (
    <label className="flex items-start justify-between gap-4 rounded-lg border border-border-subtle bg-surface-elevated p-3.5 cursor-pointer hover:border-border-strong">
      <div className="space-y-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-text-primary">{title}</span>
          {badgeText && <Badge variant="neutral">{badgeText}</Badge>}
        </div>
        <p className="text-xs text-text-muted leading-relaxed">{description}</p>
      </div>
      <input
        type="checkbox"
        checked={Boolean(checked)}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-1 h-4 w-4 accent-accent cursor-pointer shrink-0"
      />
    </label>
  );
}

export function RouteConfigPanel({ initialSettings, onSaved, onNotify }) {
  const [form, setForm] = useState({
    route_finance_helper_enabled: Boolean(initialSettings?.route_finance_helper_enabled),
    route_finance_helper_auto_fill: Boolean(initialSettings?.route_finance_helper_auto_fill),
    route_chat_data_finance: Boolean(initialSettings?.route_chat_data_finance),
    route_chat_data_accounting: Boolean(initialSettings?.route_chat_data_accounting),
    route_chat_data_form: Boolean(initialSettings?.route_chat_data_form),
    route_chat_data_qrcode: Boolean(initialSettings?.route_chat_data_qrcode),
    route_mcp_enabled: Boolean(initialSettings?.route_mcp_enabled),
  });
  const [saving, setSaving] = useState(false);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await saveAiRouteConfigAction(form);
      if (!res?.ok) {
        onNotify?.('error', 'Gagal Menyimpan Route', res?.error || 'Terjadi kesalahan.');
        return;
      }
      onSaved?.(form);
      onNotify?.('success', 'Konfigurasi Route Tersimpan', 'Integrasi rute & izin data AI diperbarui.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-4">
      <Card
        title="Integrasi AI di Halaman Lain"
        subtitle="Kontrol di mana asisten AI boleh tampil membantu input data operasional."
      >
        <div className="space-y-3">
          <ToggleRow
            title="AI Helper pada Input Transaksi Finance (/finance/transactions)"
            badgeText="Human-in-the-Loop"
            description='Menampilkan kotak input kalimat natural (contoh: "uang masuk 600rb dari pendaftaran atas nama fadli") pada modal transaksi Finance. AI mengkategorikan akun & nominal, lalu admin tetap harus mengonfirmasi dan dapat mengedit sebelum disimpan.'
            checked={form.route_finance_helper_enabled}
            onChange={(val) => setForm((p) => ({ ...p, route_finance_helper_enabled: val }))}
          />
          <ToggleRow
            title="Langsung Buka Panel AI Helper Saat Modal Finance Dibuka"
            description="Jika aktif, kotak AI Helper langsung terbuka secara default di modal transaksi Finance."
            checked={form.route_finance_helper_auto_fill}
            onChange={(val) => setForm((p) => ({ ...p, route_finance_helper_auto_fill: val }))}
          />
        </div>
      </Card>

      <Card
        title="Akses Query Data Modul dari Halaman Chat (/ai/chat)"
        subtitle="Penegakan Zero-Trust RBAC: meskipun sakelar modul di bawah aktif, akun admin yang tidak memiliki hak akses baca (can_read) pada modul tersebut akan otomatis ditolak secara deterministik oleh server."
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <ToggleRow
            title="Query Data Finance"
            badgeText="RBAC: /finance"
            description="Mengizinkan Chat AI menjawab pertanyaan uang masuk, uang keluar, transaksi tanggal tertentu, & status pending."
            checked={form.route_chat_data_finance}
            onChange={(val) => setForm((p) => ({ ...p, route_chat_data_finance: val }))}
          />
          <ToggleRow
            title="Query Data Accounting"
            badgeText="RBAC: /accounting"
            description="Mengizinkan Chat AI membaca ringkasan COA, jurnal umum, penyesuaian, dan koreksi."
            checked={form.route_chat_data_accounting}
            onChange={(val) => setForm((p) => ({ ...p, route_chat_data_accounting: val }))}
          />
          <ToggleRow
            title="Query Data Formulir"
            badgeText="RBAC: /form"
            description="Mengizinkan Chat AI membaca daftar formulir publik, status publish, dan total responden."
            checked={form.route_chat_data_form}
            onChange={(val) => setForm((p) => ({ ...p, route_chat_data_form: val }))}
          />
          <ToggleRow
            title="Query Data QR Code"
            badgeText="RBAC: /qrcode"
            description="Mengizinkan Chat AI membaca ringkasan jumlah dan riwayat QR Code terbaru."
            checked={form.route_chat_data_qrcode}
            onChange={(val) => setForm((p) => ({ ...p, route_chat_data_qrcode: val }))}
          />
        </div>
      </Card>

      <Card
        title="Akses Remote MCP Server (/api/mcp)"
        subtitle="Mengaktifkan atau mematikan secara global koneksi remote dari ChatGPT, Claude, atau Gemini."
      >
        <ToggleRow
          title="Aktifkan Endpoint Remote MCP Server"
          badgeText="Bearer PAT + RBAC"
          description="Jika dimatikan, seluruh permintaan ke /api/mcp akan ditolak (HTTP 503) meskipun token MCP masih aktif."
          checked={form.route_mcp_enabled}
          onChange={(val) => setForm((p) => ({ ...p, route_mcp_enabled: val }))}
        />
      </Card>

      <div className="flex justify-end">
        <Button type="submit" loading={saving}>
          <Icon name="Save" size={15} />
          <span>Simpan Konfigurasi Route</span>
        </Button>
      </div>
    </form>
  );
}
