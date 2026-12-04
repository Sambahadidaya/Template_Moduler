'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Card } from '@ui/Card';
import { Button } from '@ui/Button';
import { Input } from '@ui/Input';
import { Badge } from '@ui/Badge';
import { Icon } from '@ui/Icon';
import { Toast } from '@ui/Toast';
import { ConfirmDeleteDialog } from '@ui/ConfirmDeleteDialog';
import { ResponsiveDataTable } from '@/components/data-display/ResponsiveDataTable';
import { formatDateTimeWIB } from '@/lib/date';
import { deleteQrcodeAction } from '../actions/qrcode.action';
import { QrcodeCreateModal } from './QrcodeCreateModal';
import { QrcodePreviewModal } from './QrcodePreviewModal';

/**
 * Workspace Halaman Buat QR Code (/qrcode/create):
 * - Tombol "Buat QR Code" di atas tabel yang membuka Pop-up Form
 * - Tabel riwayat QR Code: No, Nama QR, Isi QR, Tanggal Buat, Action (Preview & Delete)
 */
export function QrcodeHistoryWorkspace({
  initialQrCodes = [],
  suggestedNextNo = 1,
  templates = [],
  permissions = {},
}) {
  const [qrList, setQrList] = useState(initialQrCodes);
  const [nextNo, setNextNo] = useState(suggestedNextNo);
  const [searchQuery, setSearchQuery] = useState('');
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [previewItem, setPreviewItem] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState({ open: false, type: 'success', title: '', message: '' });

  const canWrite = Boolean(permissions?.is_superadmin || permissions?.can_write);
  const canDelete = Boolean(permissions?.is_superadmin || permissions?.can_delete);

  const showToast = (type, title, message) => {
    setToast({ open: true, type, title, message });
  };

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return qrList;
    return qrList.filter(
      (item) =>
        String(item.qr_code_no ?? '').includes(q) ||
        String(item.qr_name || '').toLowerCase().includes(q) ||
        String(item.qr_content || '').toLowerCase().includes(q)
    );
  }, [qrList, searchQuery]);

  const handleCreated = (createdRow) => {
    setQrList((prev) => [createdRow, ...prev]);
    setNextNo((prev) => Math.min(32767, Math.max(prev + 1, Number(createdRow.qr_code_no || 0) + 1)));
    showToast(
      'success',
      'QR Code Tersimpan',
      `Data QR #${createdRow.qr_code_no} (${createdRow.qr_name}) berhasil disimpan ke database.`
    );
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget?.id) return;
    setDeleting(true);
    try {
      const res = await deleteQrcodeAction({ id: deleteTarget.id });
      if (!res?.ok) {
        showToast('error', 'Gagal Menghapus', res?.error || 'Tidak dapat menghapus QR Code.');
        return;
      }
      setQrList((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      showToast(
        'success',
        'QR Code Dihapus',
        `QR #${deleteTarget.qr_code_no} (${deleteTarget.qr_name}) telah dihapus permanen.`
      );
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const columns = [
    {
      key: 'qr_code_no',
      header: 'No',
      align: 'center',
      render: (row) => (
        <span className="inline-flex min-w-9 items-center justify-center rounded border border-border-subtle bg-surface-muted px-2 py-0.5 font-mono font-semibold text-text-primary">
          {row.qr_code_no}
        </span>
      ),
    },
    {
      key: 'qr_name',
      header: 'Nama QR',
      render: (row) => (
        <div className="space-y-0.5">
          <p className="font-semibold text-text-primary">{row.qr_name}</p>
          <Badge variant={row.content_type === 'url' ? 'info' : 'neutral'}>
            {row.content_type === 'url' ? 'Link / URL' : 'Teks'}
          </Badge>
        </div>
      ),
    },
    {
      key: 'qr_content',
      header: 'Isi QR',
      render: (row) => (
        <p className="max-w-md truncate font-mono text-[11px] text-text-secondary" title={row.qr_content}>
          {row.qr_content}
        </p>
      ),
    },
    {
      key: 'created_at',
      header: 'Tanggal Buat',
      render: (row) => (
        <span className="whitespace-nowrap text-text-secondary">
          {formatDateTimeWIB(row.created_at)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Action',
      align: 'right',
      render: (row) => (
        <div className="inline-flex items-center justify-end gap-1.5">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setPreviewItem(row)}
          >
            <Icon name="Eye" size={13} />
            <span>Preview</span>
          </Button>
          {canDelete && (
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => setDeleteTarget(row)}
              aria-label={`Hapus QR ${row.qr_name}`}
            >
              <Icon name="Trash2" size={13} />
              <span>Delete</span>
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-text-primary">Buat QR Code</h1>
          <p className="text-xs text-text-muted">
            Kelola riwayat QR Code; data disimpan ringan di database dan gambar dirender otomatis oleh website
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href="/qrcode/design">
            <Button variant="secondary" size="sm">
              <Icon name="Palette" size={14} />
              <span>Atur Desain QR</span>
            </Button>
          </Link>
          {canWrite && (
            <Button size="sm" onClick={() => setCreateModalOpen(true)}>
              <Icon name="Plus" size={14} />
              <span>Buat QR Code</span>
            </Button>
          )}
        </div>
      </div>

      <Card
        title="Riwayat QR Code"
        subtitle={`Menampilkan ${filteredRows.length} dari ${qrList.length} data QR tersimpan`}
        action={
          <div className="w-full sm:w-64">
            <Input
              placeholder="Cari No, Nama QR, atau Isi QR..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        }
      >
        <ResponsiveDataTable
          columns={columns}
          rows={filteredRows}
          rowKey="id"
          emptyMessage="Belum ada riwayat QR Code. Tekan tombol 'Buat QR Code' di atas untuk membuat yang pertama."
        />
      </Card>

      <QrcodeCreateModal
        open={createModalOpen}
        suggestedNextNo={nextNo}
        templates={templates}
        onClose={() => setCreateModalOpen(false)}
        onCreated={handleCreated}
        onNotify={showToast}
      />

      <QrcodePreviewModal
        open={Boolean(previewItem)}
        qrcodeItem={previewItem}
        templates={templates}
        onClose={() => setPreviewItem(null)}
        onNotify={showToast}
      />

      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        submitting={deleting}
        title="Hapus Data QR Code Permanen"
        entityLabel={deleteTarget ? `#${deleteTarget.qr_code_no} (${deleteTarget.qr_name})` : ''}
        impactItems={[
          'Data riwayat QR pada tabel qr_codes akan dihapus permanen.',
          'Jejak penghapusan akan dicatat otomatis ke tabel audit_logs.',
        ]}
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
