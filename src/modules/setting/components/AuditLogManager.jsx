'use client';

import { useMemo, useState } from 'react';
import { Card } from '@ui/Card';
import { Button } from '@ui/Button';
import { Input } from '@ui/Input';
import { Select } from '@ui/Select';
import { Badge } from '@ui/Badge';
import { Icon } from '@ui/Icon';
import { Modal } from '@ui/Modal';
import { ExportMenu } from '@ui/ExportMenu';
import { ConfirmDeleteDialog } from '@ui/ConfirmDeleteDialog';
import { Toast } from '@ui/Toast';
import { ResponsiveDataTable } from '@/components/data-display/ResponsiveDataTable';
import { formatDateTimeWIB } from '@/lib/date';
import {
  purgeAuditLogsAction,
  saveAuditRetentionSettingsAction,
} from '../actions/audit-log.action';

export function AuditLogManager({
  initialLogs = [],
  initialRetention = {},
}) {
  const [logs, setLogs] = useState(initialLogs);
  const [retention, setRetention] = useState({
    auto_purge_enabled: Boolean(initialRetention.auto_purge_enabled),
    schedule_mode: initialRetention.schedule_mode || 'weekly',
    custom_interval_days: String(initialRetention.custom_interval_days ?? 7),
    retention_days: String(initialRetention.retention_days ?? 30),
    purge_hour_wib: String(initialRetention.purge_hour_wib ?? 12),
    last_purged_at: initialRetention.last_purged_at || null,
  });

  const [moduleFilter, setModuleFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [detailLog, setDetailLog] = useState(null);
  const [savingRetention, setSavingRetention] = useState(false);
  const [purgeDialog, setPurgeDialog] = useState({ open: false, mode: 'format_all', loading: false });
  const [toast, setToast] = useState({ open: false, type: 'success', title: '', message: '' });

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((item) => {
      if (moduleFilter !== 'all' && item.module_id !== moduleFilter) return false;
      if (!q) return true;
      return (
        String(item.action_name || '').toLowerCase().includes(q) ||
        String(item.target_table || '').toLowerCase().includes(q) ||
        String(item.target_id || '').toLowerCase().includes(q) ||
        String(item.actor_label || '').toLowerCase().includes(q)
      );
    });
  }, [logs, moduleFilter, searchQuery]);

  const toggleSelectRow = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAllFiltered = () => {
    if (selectedIds.length === filteredLogs.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredLogs.map((r) => r.id));
    }
  };

  const handleSaveRetention = async (e) => {
    e.preventDefault();
    setSavingRetention(true);
    try {
      const res = await saveAuditRetentionSettingsAction({
        auto_purge_enabled: retention.auto_purge_enabled,
        schedule_mode: retention.schedule_mode,
        custom_interval_days: Number(retention.custom_interval_days || 7),
        retention_days: Number(retention.retention_days || 0),
        purge_hour_wib: Number(retention.purge_hour_wib ?? 12),
      });

      if (!res?.ok) {
        setToast({
          open: true,
          type: 'error',
          title: 'Gagal Menyimpan Pengaturan',
          message: res?.error || 'Periksa kembali input Anda.',
        });
        return;
      }

      setToast({
        open: true,
        type: 'success',
        title: 'Jadwal Auto-Delete Tersimpan',
        message: retention.auto_purge_enabled
          ? 'Pembersihan otomatis Audit Log telah diaktifkan.'
          : 'Pembersihan otomatis Audit Log dinonaktifkan.',
      });
    } finally {
      setSavingRetention(false);
    }
  };

  const handleConfirmPurge = async () => {
    setPurgeDialog((prev) => ({ ...prev, loading: true }));
    try {
      const payload =
        purgeDialog.mode === 'selected'
          ? { mode: 'selected', ids: selectedIds }
          : { mode: 'format_all' };

      const res = await purgeAuditLogsAction(payload);
      if (!res?.ok) {
        setToast({
          open: true,
          type: 'error',
          title: 'Gagal Membersihkan Audit Log',
          message: res?.error || 'Terjadi kesalahan.',
        });
        setPurgeDialog((prev) => ({ ...prev, loading: false }));
        return;
      }

      setLogs(res.logs || []);
      setSelectedIds([]);
      setPurgeDialog({ open: false, mode: 'format_all', loading: false });
      setToast({
        open: true,
        type: 'success',
        title: 'Audit Log Dibersihkan',
        message: `${res.deletedCount} baris log berhasil dihapus permanen.`,
      });
    } finally {
      setPurgeDialog((prev) => ({ ...prev, loading: false }));
    }
  };

  const columns = [
    {
      key: 'select',
      header: (
        <input
          type="checkbox"
          aria-label="Pilih semua baris"
          checked={filteredLogs.length > 0 && selectedIds.length === filteredLogs.length}
          onChange={toggleSelectAllFiltered}
          className="h-3.5 w-3.5 accent-accent cursor-pointer"
        />
      ),
      render: (r) => (
        <input
          type="checkbox"
          checked={selectedIds.includes(r.id)}
          onChange={() => toggleSelectRow(r.id)}
          className="h-3.5 w-3.5 accent-accent cursor-pointer"
        />
      ),
    },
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
      key: 'actor_label',
      header: 'Aktor',
      render: (r) => <span className="font-medium text-text-primary">{r.actor_label}</span>,
    },
    {
      key: 'module_id',
      header: 'Modul',
      render: (r) => <Badge variant="neutral">{String(r.module_id).toUpperCase()}</Badge>,
    },
    {
      key: 'action_name',
      header: 'Aksi Keamanan',
      render: (r) => <span className="font-mono text-xs text-text-primary">{r.action_name}</span>,
    },
    {
      key: 'target_table',
      header: 'Target',
      render: (r) => (
        <span className="text-xs text-text-secondary">
          {r.target_table} · <code className="font-mono text-[11px]">{String(r.target_id).slice(0, 14)}</code>
        </span>
      ),
    },
    {
      key: 'detail',
      header: 'Rincian',
      align: 'right',
      render: (r) => (
        <Button variant="secondary" size="sm" onClick={() => setDetailLog(r)}>
          <Icon name="Eye" size={13} />
          <span>Payload</span>
        </Button>
      ),
    },
  ];

  const exportRows = filteredLogs.map((r) => ({
    created_at: formatDateTimeWIB(r.created_at),
    actor_label: r.actor_label,
    module_id: String(r.module_id).toUpperCase(),
    action_name: r.action_name,
    target: `${r.target_table} (${r.target_id})`,
  }));

  return (
    <div className="space-y-5">
      <Card
        title="Pengaturan Auto-Delete / Format Otomatis Audit Log"
        subtitle="Dieksekusi otomatis oleh pemicu terjadwal (setiap hari jam 12:00, mingguan, atau interval hari kustom)"
      >
        <form onSubmit={handleSaveRetention} className="space-y-4">
          <label className="flex items-center gap-2.5 text-xs font-semibold text-text-primary cursor-pointer">
            <input
              type="checkbox"
              checked={retention.auto_purge_enabled}
              onChange={(e) =>
                setRetention((p) => ({ ...p, auto_purge_enabled: e.target.checked }))
              }
              className="h-4 w-4 accent-accent"
            />
            <span>Aktifkan penghapusan otomatis (Auto-Delete) Audit Log secara terjadwal</span>
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <Select
              label="Frekuensi Jadwal"
              value={retention.schedule_mode}
              options={[
                { value: 'daily_12', label: 'Setiap 1 Hari Sekali (Jam 12:00)' },
                { value: 'weekly', label: 'Setiap 1 Minggu Sekali' },
                { value: 'custom_days', label: 'Custom Interval Hari' },
              ]}
              onChange={(e) =>
                setRetention((p) => ({ ...p, schedule_mode: e.target.value }))
              }
            />

            {retention.schedule_mode === 'custom_days' ? (
              <Input
                label="Setiap Berapa Hari"
                type="number"
                min={1}
                max={365}
                value={retention.custom_interval_days}
                onChange={(e) =>
                  setRetention((p) => ({ ...p, custom_interval_days: e.target.value }))
                }
              />
            ) : (
              <Input
                label="Jam Eksekusi (WIB 0-23)"
                type="number"
                min={0}
                max={23}
                value={retention.purge_hour_wib}
                onChange={(e) =>
                  setRetention((p) => ({ ...p, purge_hour_wib: e.target.value }))
                }
              />
            )}

            <Input
              label="Umur Log yang Dihapus (Hari)"
              type="number"
              min={0}
              max={365}
              hint="Isi 0 untuk format bersih semua"
              value={retention.retention_days}
              onChange={(e) =>
                setRetention((p) => ({ ...p, retention_days: e.target.value }))
              }
            />

            <div className="flex items-end">
              <Button type="submit" size="sm" className="w-full" loading={savingRetention}>
                <Icon name="Save" size={14} />
                <span>Simpan Jadwal</span>
              </Button>
            </div>
          </div>

          {retention.last_purged_at && (
            <p className="text-[11px] text-text-muted">
              Terakhir dibersihkan pada: {formatDateTimeWIB(retention.last_purged_at)}
            </p>
          )}
        </form>
      </Card>

      <Card
        title="Rekam Jejak Audit Keamanan (Audit Logs)"
        subtitle={`Menampilkan ${filteredLogs.length} catatan aktivitas mutasi data & keamanan`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {selectedIds.length > 0 && (
              <Button
                variant="danger"
                size="sm"
                onClick={() => setPurgeDialog({ open: true, mode: 'selected', loading: false })}
              >
                <Icon name="Trash2" size={13} />
                <span>Hapus Terpilih ({selectedIds.length})</span>
              </Button>
            )}
            <Button
              variant="danger"
              size="sm"
              disabled={logs.length === 0}
              onClick={() => setPurgeDialog({ open: true, mode: 'format_all', loading: false })}
            >
              <Icon name="RotateCcw" size={13} />
              <span>Format Semua Audit Log</span>
            </Button>
            <ExportMenu
              moduleId="setting"
              pagePath="/setting/audit"
              title="Laporan Audit Log Keamanan"
              filenameBase="audit-logs"
              columns={[
                { key: 'created_at', header: 'Waktu (WIB)', widthWeight: 1.4 },
                { key: 'actor_label', header: 'Aktor', widthWeight: 1.1 },
                { key: 'module_id', header: 'Modul', widthWeight: 0.9 },
                { key: 'action_name', header: 'Aksi', widthWeight: 1.8 },
                { key: 'target', header: 'Target Entitas', widthWeight: 1.8 },
              ]}
              rows={exportRows}
            />
          </div>
        }
      >
        <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Select
            label="Filter Modul"
            value={moduleFilter}
            options={[
              { value: 'all', label: 'Semua Modul' },
              { value: 'finance', label: 'Finance' },
              { value: 'accounting', label: 'Accounting' },
              { value: 'form', label: 'Formulir' },
              { value: 'setting', label: 'Setting & RBAC' },
            ]}
            onChange={(e) => setModuleFilter(e.target.value)}
          />
          <div className="sm:col-span-2">
            <Input
              label="Cari Aksi / Tabel / Aktor"
              placeholder="Ketik kata kunci misal HARD_DELETE, LOGIN, JRN..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        <ResponsiveDataTable
          columns={columns}
          rows={filteredLogs}
          emptyMessage="Belum ada catatan Audit Log tersimpan."
        />
      </Card>

      <Modal
        open={Boolean(detailLog)}
        onClose={() => setDetailLog(null)}
        title={`Detail Audit #${detailLog?.id || ''}`}
        description={`${detailLog?.action_name || ''} · ${detailLog ? formatDateTimeWIB(detailLog.created_at) : ''}`}
        maxWidthClass="max-w-xl"
        footer={
          <Button size="sm" onClick={() => setDetailLog(null)}>
            Tutup
          </Button>
        }
      >
        {detailLog && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2 rounded border border-border-subtle bg-surface-muted p-2.5">
              <div>
                <p className="text-text-muted">Aktor</p>
                <p className="font-semibold text-text-primary">{detailLog.actor_label}</p>
              </div>
              <div>
                <p className="text-text-muted">Tabel & Target ID</p>
                <p className="font-mono text-text-primary">
                  {detailLog.target_table} / {detailLog.target_id}
                </p>
              </div>
            </div>
            <div>
              <p className="mb-1 font-semibold text-text-primary">Snapshot / Payload Diff (JSON):</p>
              <pre className="max-h-72 overflow-auto rounded-md border border-border-strong bg-surface-muted p-3 font-mono text-[11px] text-text-primary">
                {JSON.stringify(detailLog.payload_diff || {}, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDeleteDialog
        open={purgeDialog.open}
        onClose={() => setPurgeDialog((prev) => ({ ...prev, open: false }))}
        onConfirm={handleConfirmPurge}
        title={
          purgeDialog.mode === 'selected'
            ? `Hapus ${selectedIds.length} Baris Audit Log`
            : 'Format / Bersihkan Seluruh Audit Log'
        }
        entityLabel={
          purgeDialog.mode === 'selected'
            ? `${selectedIds.length} baris log terpilih`
            : 'Seluruh tabel audit_logs'
        }
        confirmLabel={
          purgeDialog.mode === 'selected' ? 'Hapus Baris Terpilih' : 'Format Semua Log'
        }
        impactItems={[
          purgeDialog.mode === 'selected'
            ? `${selectedIds.length} baris rekam jejak yang dicentang akan dihapus secara permanen.`
            : 'Seluruh catatan riwayat Audit Log pada database akan dikosongkan (diformat).',
          'Sistem akan menyisipkan 1 baris ringkas AUDIT_LOGS_PURGED sebagai penanda bahwa pembersihan telah dilakukan.',
        ]}
        submitting={purgeDialog.loading}
      />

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
