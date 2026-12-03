'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Card } from '@ui/Card';
import { Button } from '@ui/Button';
import { Badge } from '@ui/Badge';
import { Icon } from '@ui/Icon';
import { ConfirmDeleteDialog } from '@ui/ConfirmDeleteDialog';
import { Toast } from '@ui/Toast';
import { ResponsiveDataTable } from '@/components/data-display/ResponsiveDataTable';
import { formatCurrencyIDR } from '@/lib/currency';
import { previewDeleteImpactAction } from '@modules/finance/actions/delete-transaction.action';
import {
  deleteDynamicFormAction,
  toggleDynamicFormStatusAction,
} from '../actions/form-builder.action';

function resolvePublicPath(form) {
  return `/f/${form?.custom_slug || form?.short_id}`;
}

/**
 * Tabel bersama Daftar Formulir Terdaftar yang dipakai di halaman /form
 * sekaligus ditampilkan di bagian paling bawah /form/builder/new.
 * Mendukung aktivasi/nonaktivasi formulir serta penghapusan permanen berantai.
 */
export function FormListTable({
  forms = [],
  title = 'Daftar Formulir Terdaftar',
  subtitle = 'Kelola tautan publik, edit susunan pertanyaan, periksa analitik responden, nonaktifkan, atau hapus permanen',
}) {
  const router = useRouter();
  const [rows, setRows] = useState(forms);
  const [togglingId, setTogglingId] = useState(null);
  const [deleteDialog, setDeleteDialog] = useState({
    open: false,
    target: null,
    entityLabel: '',
    impactItems: [],
    loadingImpact: false,
    deleting: false,
  });
  const [toast, setToast] = useState({ open: false, type: 'success', title: '', message: '' });

  useEffect(() => {
    setRows(forms);
  }, [forms]);

  const handleTogglePublish = async (formRow) => {
    setTogglingId(formRow.id);
    try {
      const nextStatus = !formRow.is_published;
      const res = await toggleDynamicFormStatusAction({
        form_id: formRow.id,
        is_published: nextStatus,
      });

      if (!res?.ok) {
        setToast({
          open: true,
          type: 'error',
          title: 'Gagal Mengubah Status Formulir',
          message: res?.error || 'Tidak dapat mengubah status publikasi formulir.',
        });
        return;
      }

      setRows((prev) =>
        prev.map((item) =>
          item.id === formRow.id ? { ...item, is_published: nextStatus } : item
        )
      );

      setToast({
        open: true,
        type: 'success',
        title: nextStatus ? 'Formulir Diaktifkan' : 'Formulir Dinonaktifkan',
        message: nextStatus
          ? `"${formRow.title}" kini dapat diakses kembali oleh responden publik.`
          : `"${formRow.title}" dinonaktifkan dan tidak dapat diisi oleh responden publik.`,
      });
      router.refresh();
    } finally {
      setTogglingId(null);
    }
  };

  const openDeleteModal = async (formRow) => {
    setDeleteDialog({
      open: true,
      target: formRow,
      entityLabel: `${formRow.title} (${resolvePublicPath(formRow)})`,
      impactItems: [],
      loadingImpact: true,
      deleting: false,
    });

    const preview = await previewDeleteImpactAction({
      kind: 'dynamic_form',
      id: formRow.id,
    });

    setDeleteDialog((prev) => ({
      ...prev,
      loadingImpact: false,
      entityLabel: preview?.entityLabel || prev.entityLabel,
      impactItems: preview?.impactItems || [],
    }));
  };

  const handleConfirmDelete = async () => {
    const target = deleteDialog.target;
    if (!target) return;

    setDeleteDialog((prev) => ({ ...prev, deleting: true }));
    try {
      const res = await deleteDynamicFormAction({
        form_id: target.id,
      });

      if (!res?.ok) {
        setToast({
          open: true,
          type: 'error',
          title: 'Gagal Menghapus Formulir',
          message: res?.error || 'Terjadi kesalahan saat menghapus formulir.',
        });
        setDeleteDialog((prev) => ({ ...prev, deleting: false }));
        return;
      }

      setRows((prev) => prev.filter((item) => item.id !== target.id));
      setDeleteDialog({
        open: false,
        target: null,
        entityLabel: '',
        impactItems: [],
        loadingImpact: false,
        deleting: false,
      });

      setToast({
        open: true,
        type: 'success',
        title: 'Formulir Dihapus Permanen',
        message: `"${target.title}" beserta responden, transaksi & jurnal terkait telah dihapus secara permanen.`,
      });
      router.refresh();
    } finally {
      setDeleteDialog((prev) => ({ ...prev, deleting: false }));
    }
  };

  const columns = [
    {
      key: 'title',
      header: 'Judul Formulir',
      render: (r) => {
        const isStd = r.form_type === 'standard';
        return (
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="font-semibold text-text-primary">{r.title}</p>
              <Badge variant={isStd ? 'neutral' : 'primary'} showDot={false}>
                {isStd ? 'Biasa' : 'Pembayaran'}
              </Badge>
            </div>
            {!isStd && r.discount_type && r.discount_type !== 'none' && Number(r.discount_value || 0) > 0 && (
              <p className="text-[11px] text-text-muted">
                Promo:{' '}
                {r.discount_type === 'percentage'
                  ? `Diskon ${Number(r.discount_value)}%`
                  : `Potongan ${formatCurrencyIDR(r.discount_value)}`}
              </p>
            )}
          </div>
        );
      },
    },
    {
      key: 'slug',
      header: 'Tautan Publik',
      render: (r) => {
        const path = resolvePublicPath(r);
        return r.is_published ? (
          <Link href={path} target="_blank" className="font-mono text-xs text-accent hover:underline">
            {path}
          </Link>
        ) : (
          <span className="font-mono text-xs text-text-muted line-through" title="Formulir sedang nonaktif">
            {path}
          </span>
        );
      },
    },
    {
      key: 'unit_amount',
      header: 'Biaya Satuan',
      align: 'right',
      render: (r) =>
        r.form_type === 'standard' ? (
          <span className="text-xs text-text-muted">Tanpa Biaya</span>
        ) : (
          formatCurrencyIDR(r.unit_amount)
        ),
    },
    {
      key: 'total_submissions',
      header: 'Responden',
      align: 'center',
      render: (r) => (
        <span className="font-mono text-xs text-text-secondary">
          {r.form_type === 'standard'
            ? `${Number(r.total_submissions ?? 0)} respons`
            : `${Number(r.total_submissions ?? 0)} (${Number(r.valid_count ?? 0)} valid)`}
        </span>
      ),
    },
    {
      key: 'is_published',
      header: 'Status',
      render: (r) => (
        <Badge variant={r.is_published ? 'primary' : 'neutral'}>
          {r.is_published ? 'Aktif' : 'Nonaktif'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Kelola',
      align: 'right',
      render: (r) => (
        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
          <Link href={`/form/builder/${r.id}`}>
            <Button variant="secondary" size="sm">
              <Icon name="Pencil" size={13} />
              <span>Edit</span>
            </Button>
          </Link>
          <Link href={`/form/responses/${r.id}`}>
            <Button variant="secondary" size="sm">
              <Icon name="BarChart3" size={13} />
              <span>Responden</span>
            </Button>
          </Link>
          <Button
            variant="secondary"
            size="sm"
            loading={togglingId === r.id}
            onClick={() => handleTogglePublish(r)}
            title={
              r.is_published
                ? 'Nonaktifkan agar tidak bisa diakses publik'
                : 'Aktifkan kembali formulir publik'
            }
          >
            <Icon name={r.is_published ? 'EyeOff' : 'Eye'} size={13} />
            <span>{r.is_published ? 'Nonaktifkan' : 'Aktifkan'}</span>
          </Button>
          <Button
            variant="danger"
            size="icon"
            title="Hapus formulir secara permanen beserta data terkait"
            disabled={togglingId === r.id}
            onClick={() => openDeleteModal(r)}
          >
            <Icon name="Trash2" size={14} />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <Card title={title} subtitle={subtitle}>
        <ResponsiveDataTable
          columns={columns}
          rows={rows}
          emptyMessage="Belum ada formulir terdaftar. Buat dan publikasikan formulir baru di atas."
        />
      </Card>

      <ConfirmDeleteDialog
        open={deleteDialog.open}
        onClose={() =>
          setDeleteDialog((prev) => ({ ...prev, open: false, target: null }))
        }
        onConfirm={handleConfirmDelete}
        title="Peringatan Hapus Permanen Formulir"
        entityLabel={deleteDialog.entityLabel}
        impactItems={deleteDialog.impactItems}
        loadingImpact={deleteDialog.loadingImpact}
        submitting={deleteDialog.deleting}
      />

      <Toast
        open={toast.open}
        type={toast.type}
        title={toast.title}
        message={toast.message}
        onClose={() => setToast((prev) => ({ ...prev, open: false }))}
      />
    </>
  );
}
