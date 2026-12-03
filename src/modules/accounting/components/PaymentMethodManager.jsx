'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card } from '@ui/Card';
import { Input } from '@ui/Input';
import { Select } from '@ui/Select';
import { Button } from '@ui/Button';
import { Badge } from '@ui/Badge';
import { Icon } from '@ui/Icon';
import { Modal } from '@ui/Modal';
import { Toast } from '@ui/Toast';
import { ResponsiveDataTable } from '@/components/data-display/ResponsiveDataTable';
import {
  deletePaymentMethodAction,
  savePaymentMethodAction,
  togglePaymentMethodActiveAction,
} from '../actions/payment-method.action';

const METHOD_TYPE_LABELS = {
  bank_transfer: 'Transfer Bank',
  ewallet: 'E-Wallet',
  qris: 'QRIS',
  cash: 'Tunai / Cash',
};

function createEmptyForm(coaAccounts = []) {
  const preferredCoa =
    coaAccounts.find((c) => c.is_payment_method || c.account_type === 'asset') ||
    coaAccounts[0];

  return {
    id: undefined,
    name: '',
    method_type: 'bank_transfer',
    coa_id: preferredCoa?.id || '',
    account_number: '',
    account_holder: '',
    qris_image_path: null,
    qris_base64: null,
    qris_preview_url: null,
    clear_qris: false,
    instructions: '',
    is_active: true,
    sort_order: 10,
  };
}

export function PaymentMethodManager({
  initialPaymentMethods = [],
  coaAccounts = [],
}) {
  const router = useRouter();
  const [methods, setMethods] = useState(initialPaymentMethods);
  const [modalOpen, setModalOpen] = useState(false);
  const [qrisViewRow, setQrisViewRow] = useState(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState(() => createEmptyForm(coaAccounts));
  const [toast, setToast] = useState({ open: false, type: 'success', title: '', message: '' });

  const assetAndPaymentCoas = coaAccounts.filter(
    (c) => c.account_type === 'asset' || c.is_payment_method
  );
  const availableCoas = assetAndPaymentCoas.length > 0 ? assetAndPaymentCoas : coaAccounts;

  const openCreateModal = () => {
    setForm(createEmptyForm(availableCoas));
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (row) => {
    setForm({
      id: row.id,
      name: row.name || '',
      method_type: row.method_type || 'bank_transfer',
      coa_id: row.coa_id || availableCoas[0]?.id || '',
      account_number: row.account_number || '',
      account_holder: row.account_holder || '',
      qris_image_path: row.qris_image_path || null,
      qris_base64: null,
      qris_preview_url: row.qris_signed_url || null,
      clear_qris: false,
      instructions: row.instructions || '',
      is_active: Boolean(row.is_active),
      sort_order: Number(row.sort_order ?? 10),
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleQrisFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setFormError('Ukuran gambar QRIS maksimal 2 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setForm((prev) => ({
        ...prev,
        qris_base64: dataUrl,
        qris_preview_url: dataUrl,
        clear_qris: false,
      }));
      setFormError('');
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      const res = await savePaymentMethodAction({
        id: form.id,
        name: form.name,
        method_type: form.method_type,
        coa_id: form.coa_id,
        account_number: form.account_number,
        account_holder: form.account_holder,
        qris_image_path: form.qris_image_path,
        qris_base64: form.qris_base64,
        clear_qris: form.clear_qris,
        instructions: form.instructions,
        is_active: form.is_active,
        sort_order: Number(form.sort_order || 10),
      });

      if (!res?.ok) {
        setFormError(res?.error || 'Gagal menyimpan metode pembayaran.');
        return;
      }

      const saved = res.paymentMethod;
      const hydratedRow = {
        ...saved,
        coa_code: saved.coa_accounts?.code || '-',
        coa_name: saved.coa_accounts?.name || '-',
        qris_signed_url: form.qris_base64 || form.qris_preview_url || null,
      };

      setMethods((prev) => {
        const exists = prev.some((m) => m.id === saved.id);
        if (exists) {
          return prev.map((m) => (m.id === saved.id ? hydratedRow : m));
        }
        return [...prev, hydratedRow];
      });

      setModalOpen(false);
      setToast({
        open: true,
        type: 'success',
        title: form.id ? 'Metode Pembayaran Diperbarui' : 'Metode Pembayaran Ditambahkan',
        message: `${saved.name} telah terhubung dengan akun COA ${hydratedRow.coa_code}.`,
      });
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (row) => {
    setBusyId(row.id);
    try {
      const nextActive = !row.is_active;
      const res = await togglePaymentMethodActiveAction({
        id: row.id,
        is_active: nextActive,
      });

      if (!res?.ok) {
        setToast({
          open: true,
          type: 'error',
          title: 'Gagal Mengubah Status',
          message: res?.error || 'Tidak dapat mengubah status metode pembayaran.',
        });
        return;
      }

      setMethods((prev) =>
        prev.map((m) => (m.id === row.id ? { ...m, is_active: nextActive } : m))
      );
      setToast({
        open: true,
        type: 'success',
        title: nextActive ? 'Metode Diaktifkan' : 'Metode Dinonaktifkan',
        message: `${row.name} kini berstatus ${nextActive ? 'Aktif' : 'Nonaktif'}.`,
      });
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (row) => {
    setBusyId(row.id);
    try {
      const res = await deletePaymentMethodAction({ id: row.id });
      if (!res?.ok) {
        setToast({
          open: true,
          type: 'error',
          title: 'Tidak Dapat Menghapus',
          message: res?.error || 'Metode pembayaran sedang digunakan.',
        });
        return;
      }

      setMethods((prev) => prev.filter((m) => m.id !== row.id));
      setToast({
        open: true,
        type: 'success',
        title: 'Metode Pembayaran Dihapus',
        message: `${row.name} telah dihapus dari daftar metode pembayaran.`,
      });
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  const columns = [
    {
      key: 'name',
      header: 'Nama Metode',
      render: (r) => (
        <div>
          <p className="font-semibold text-text-primary">{r.name}</p>
          {r.instructions && (
            <p className="text-[11px] text-text-muted line-clamp-1">{r.instructions}</p>
          )}
        </div>
      ),
    },
    {
      key: 'method_type',
      header: 'Jenis',
      render: (r) => (
        <Badge variant="neutral">
          {METHOD_TYPE_LABELS[r.method_type] || r.method_type}
        </Badge>
      ),
    },
    {
      key: 'account_info',
      header: 'Rekening / Nomor / QRIS',
      render: (r) => {
        if (r.method_type === 'cash') {
          return <span className="text-xs text-text-muted">Tunai langsung (Tanpa rekening)</span>;
        }
        if (r.method_type === 'qris') {
          return (
            <div className="flex items-center gap-2">
              <span className="text-xs text-text-secondary">
                {r.account_holder ? `Merchant: ${r.account_holder}` : 'Kode QRIS Tersedia'}
              </span>
              {r.qris_signed_url && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setQrisViewRow(r)}
                >
                  <Icon name="QrCode" size={13} />
                  <span>Lihat QRIS</span>
                </Button>
              )}
            </div>
          );
        }
        return (
          <div className="text-xs">
            <p className="font-mono font-semibold text-text-primary">{r.account_number || '-'}</p>
            {r.account_holder && (
              <p className="text-[11px] text-text-muted">a.n. {r.account_holder}</p>
            )}
          </div>
        );
      },
    },
    {
      key: 'coa',
      header: 'Akun COA Jurnal',
      render: (r) => (
        <span className="font-mono text-xs text-text-secondary">
          {r.coa_code} — {r.coa_name}
        </span>
      ),
    },
    {
      key: 'is_active',
      header: 'Status',
      render: (r) => (
        <Badge variant={r.is_active ? 'primary' : 'neutral'}>
          {r.is_active ? 'Aktif' : 'Nonaktif'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Kelola',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1.5">
          <Button
            variant="secondary"
            size="sm"
            disabled={busyId === r.id}
            onClick={() => openEditModal(r)}
          >
            <Icon name="Pencil" size={13} />
            <span>Edit</span>
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={busyId === r.id}
            onClick={() => handleToggleActive(r)}
          >
            <Icon name={r.is_active ? 'EyeOff' : 'Eye'} size={13} />
            <span>{r.is_active ? 'Nonaktifkan' : 'Aktifkan'}</span>
          </Button>
          <Button
            variant="danger"
            size="icon"
            title="Hapus metode pembayaran"
            disabled={busyId === r.id}
            onClick={() => handleDelete(r)}
          >
            <Icon name="Trash2" size={14} />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <Card
        title="Daftar Metode Pembayaran Formulir & Kas"
        subtitle="Atur nomor rekening bank (SeaBank, BCA, dll.), E-Wallet (DANA, OVO), QRIS, atau Tunai dan hubungkan ke akun COA agar otomatis masuk ke Jurnal Entry"
        actions={
          <Button size="sm" onClick={openCreateModal}>
            <Icon name="Plus" size={14} />
            <span>Tambah Metode Pembayaran</span>
          </Button>
        }
      >
        <ResponsiveDataTable
          columns={columns}
          rows={methods}
          emptyMessage="Belum ada metode pembayaran. Klik 'Tambah Metode Pembayaran' untuk menghubungkan rekening/E-Wallet/QRIS ke akun COA."
        />
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? 'Edit Metode Pembayaran' : 'Tambah Metode Pembayaran Baru'}
        description="Metode pembayaran ini akan tampil pada Pembuatan Formulir & Halaman Pembayaran Publik, serta tetap tercatat ke Akun COA yang dipilih."
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Nama Metode Pembayaran"
              required
              placeholder="Contoh: SeaBank / DANA / QRIS Resmi"
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
            />
            <Select
              label="Tipe Pembayaran"
              value={form.method_type}
              options={[
                { value: 'bank_transfer', label: 'Transfer Bank (No. Rekening)' },
                { value: 'ewallet', label: 'E-Wallet (No. DANA / OVO / GoPay)' },
                { value: 'qris', label: 'QRIS (Upload Gambar QR)' },
                { value: 'cash', label: 'Tunai / Cash (Tanpa Nomor/QR)' },
              ]}
              onChange={(e) => setForm((p) => ({ ...p, method_type: e.target.value }))}
            />
          </div>

          <Select
            label="Hubungkan ke Akun COA Akuntansi (Tujuan Jurnal)"
            value={form.coa_id}
            options={availableCoas.map((c) => ({
              value: c.id,
              label: `${c.code} — ${c.name}`,
            }))}
            onChange={(e) => setForm((p) => ({ ...p, coa_id: e.target.value }))}
          />

          {(form.method_type === 'bank_transfer' || form.method_type === 'ewallet') && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label={
                  form.method_type === 'bank_transfer'
                    ? 'Nomor Rekening Bank'
                    : 'Nomor E-Wallet / No. HP'
                }
                required
                placeholder={
                  form.method_type === 'bank_transfer' ? '901234567890' : '081234567890'
                }
                value={form.account_number}
                onChange={(e) => setForm((p) => ({ ...p, account_number: e.target.value }))}
              />
              <Input
                label="Atas Nama Pemilik"
                placeholder="Nama pemilik rekening / akun"
                value={form.account_holder}
                onChange={(e) => setForm((p) => ({ ...p, account_holder: e.target.value }))}
              />
            </div>
          )}

          {form.method_type === 'qris' && (
            <div className="space-y-3 rounded-lg border border-border-subtle bg-surface-muted p-3">
              <Input
                label="Nama Merchant QRIS (Opsional)"
                placeholder="Contoh: Panitia Kegiatan Resmi"
                value={form.account_holder}
                onChange={(e) => setForm((p) => ({ ...p, account_holder: e.target.value }))}
              />
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-text-secondary">
                  Unggah Gambar Kode QRIS (JPG/PNG/WebP, Maks. 2 MB)
                </label>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleQrisFileChange}
                  className="block w-full text-xs text-text-secondary file:mr-3 file:rounded-md file:border file:border-border-strong file:bg-surface file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-text-primary hover:file:bg-surface-muted cursor-pointer"
                />
              </div>
              {form.qris_preview_url && (
                <div className="flex items-center gap-3 rounded-md border border-border-subtle bg-surface p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={form.qris_preview_url}
                    alt="Pratinjau QRIS"
                    className="h-24 w-24 rounded border border-border-subtle object-contain bg-surface"
                  />
                  <div className="text-xs text-text-secondary space-y-1">
                    <p className="font-semibold text-text-primary">Gambar QRIS siap digunakan</p>
                    <p className="text-[11px] text-text-muted">
                      Responden dapat memindai atau mengunduh gambar QRIS ini pada formulir publik.
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <Input
                label="Petunjuk Pembayaran (Opsional)"
                placeholder="Contoh: Pastikan nominal transfer sesuai hingga digit terakhir"
                value={form.instructions}
                onChange={(e) => setForm((p) => ({ ...p, instructions: e.target.value }))}
              />
            </div>
            <Input
              label="Urutan Tampil"
              type="number"
              min={0}
              max={1000}
              value={form.sort_order}
              onChange={(e) => setForm((p) => ({ ...p, sort_order: e.target.value }))}
            />
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-text-primary cursor-pointer">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm((p) => ({ ...p, is_active: e.target.checked }))}
              className="h-4 w-4 accent-accent"
            />
            <span>Aktifkan metode pembayaran ini untuk dipilih di Form Builder</span>
          </label>

          {formError && <p className="text-xs font-medium text-danger">{formError}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" size="sm" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" size="sm" loading={saving}>
              <Icon name="Save" size={14} />
              <span>Simpan Metode</span>
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(qrisViewRow)}
        onClose={() => setQrisViewRow(null)}
        title={`Kode QRIS — ${qrisViewRow?.name || ''}`}
        description={qrisViewRow?.account_holder ? `Merchant: ${qrisViewRow.account_holder}` : ''}
        maxWidthClass="max-w-sm"
        footer={
          <Button size="sm" onClick={() => setQrisViewRow(null)}>
            Tutup
          </Button>
        }
      >
        {qrisViewRow?.qris_signed_url && (
          <div className="flex flex-col items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrisViewRow.qris_signed_url}
              alt={qrisViewRow.name}
              className="max-h-72 w-auto rounded-lg border border-border-subtle bg-surface p-2 object-contain"
            />
          </div>
        )}
      </Modal>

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
