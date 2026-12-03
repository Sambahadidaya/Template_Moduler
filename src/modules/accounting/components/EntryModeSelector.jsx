'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card } from '@ui/Card';
import { Button } from '@ui/Button';
import { Input } from '@ui/Input';
import { Select } from '@ui/Select';
import { Badge } from '@ui/Badge';
import { Modal } from '@ui/Modal';
import { Icon } from '@ui/Icon';
import { ExportMenu } from '@ui/ExportMenu';
import { ConfirmDeleteDialog } from '@ui/ConfirmDeleteDialog';
import { ResponsiveDataTable } from '@/components/data-display/ResponsiveDataTable';
import { ENTRY_MODE_DEFINITIONS } from '@/config/accounting.defaults';
import { updateEntryModeConfigAction } from '../actions/config-entry.action';
import { deleteCoaAccountAction, saveCoaAccountAction } from '../actions/coa.action';

export function EntryModeSelector({ initialSettings }) {
  const [entryMode, setEntryMode] = useState(initialSettings?.entry_mode || 'double');
  const [autoPost, setAutoPost] = useState(
    initialSettings?.auto_post_from_finance ?? true
  );
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');

  const handleSave = async () => {
    setSaving(true);
    setFeedback('');
    try {
      const res = await updateEntryModeConfigAction({
        entry_mode: entryMode,
        auto_post_from_finance: autoPost,
      });
      setFeedback(
        res.ok ? 'Strategi posting akuntansi diperbarui.' : res.error
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card
      title="Strategi Posting Akuntansi Multi-Entry"
      subtitle="Mode pencatatan otomatis saat pembayaran Finance diverifikasi"
      actions={
        <Button size="sm" loading={saving} onClick={handleSave}>
          <Icon name="Save" size={14} />
          <span>Simpan</span>
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {Object.values(ENTRY_MODE_DEFINITIONS).map((mode) => {
            const active = entryMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => setEntryMode(mode.id)}
                className={`rounded-md border p-3 text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-accent bg-surface-muted'
                    : 'border-border-subtle bg-surface hover:bg-surface-muted'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-text-primary">
                    {mode.label}
                  </span>
                  <Badge variant={active ? 'primary' : 'neutral'}>
                    {mode.legsCount} Kaki
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-text-muted leading-relaxed">
                  {mode.description}
                </p>
              </button>
            );
          })}
        </div>

        <label className="flex items-center justify-between rounded-md border border-border-subtle bg-surface-muted px-3.5 py-2.5 cursor-pointer">
          <div>
            <p className="text-xs font-medium text-text-primary">
              Auto-Posting dari Verifikasi Finance
            </p>
            <p className="text-[11px] text-text-muted">
              Otomatis menerbitkan nomor jurnal umum (JRN) ketika bukti bayar disetujui.
            </p>
          </div>
          <input
            type="checkbox"
            checked={autoPost}
            onChange={(e) => setAutoPost(e.target.checked)}
            className="h-4 w-4 accent-accent"
          />
        </label>

        {feedback && <p className="text-xs font-medium text-text-primary">{feedback}</p>}
      </div>
    </Card>
  );
}

export function CoaManagerSection({ initialCoaAccounts = [], permissions = null }) {
  const router = useRouter();
  const [accounts, setAccounts] = useState(initialCoaAccounts);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [accountType, setAccountType] = useState('asset');
  const [normalBalance, setNormalBalance] = useState('debit');
  const [isPaymentMethod, setIsPaymentMethod] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const canWrite = permissions ? Boolean(permissions.is_superadmin || permissions.can_write) : true;
  const canEdit = permissions ? Boolean(permissions.is_superadmin || permissions.can_edit) : true;
  const canDelete = permissions
    ? Boolean(permissions.is_superadmin || permissions.can_delete)
    : true;

  const openCreateModal = () => {
    setEditingAccount(null);
    setCode('');
    setName('');
    setAccountType('asset');
    setNormalBalance('debit');
    setIsPaymentMethod(false);
    setIsActive(true);
    setStatusMsg('');
    setModalOpen(true);
  };

  const openEditModal = (account) => {
    setEditingAccount(account);
    setCode(account.code || '');
    setName(account.name || '');
    setAccountType(account.account_type || 'asset');
    setNormalBalance(account.normal_balance || 'debit');
    setIsPaymentMethod(Boolean(account.is_payment_method));
    setIsActive(account.is_active !== false);
    setStatusMsg('');
    setModalOpen(true);
  };

  const handleSaveAccount = async (e) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg('');
    setFeedback({ type: '', text: '' });
    try {
      const payload = {
        code,
        name,
        account_type: accountType,
        normal_balance: normalBalance,
        is_payment_method: isPaymentMethod,
        is_active: isActive,
        sort_order: editingAccount ? Number(editingAccount.sort_order ?? 10) : accounts.length + 1,
      };
      if (editingAccount?.id) {
        payload.id = editingAccount.id;
      }

      const res = await saveCoaAccountAction(payload);
      if (!res.ok) {
        setStatusMsg(res.error);
        return;
      }

      if (editingAccount?.id) {
        setAccounts((prev) =>
          prev.map((acc) => (acc.id === res.account.id ? res.account : acc))
        );
        setFeedback({
          type: 'success',
          text: `Akun ${res.account.code} — ${res.account.name} berhasil diperbarui.`,
        });
      } else {
        setAccounts((prev) => [...prev, res.account]);
        setFeedback({
          type: 'success',
          text: `Akun ${res.account.code} — ${res.account.name} berhasil ditambahkan.`,
        });
      }

      setEditingAccount(null);
      setCode('');
      setName('');
      setIsPaymentMethod(false);
      setIsActive(true);
      setModalOpen(false);
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setFeedback({ type: '', text: '' });
    try {
      const res = await deleteCoaAccountAction({ id: deleteTarget.id });
      if (!res.ok) {
        setFeedback({ type: 'danger', text: res.error || 'Gagal menghapus akun COA.' });
        setDeleteTarget(null);
        return;
      }

      setAccounts((prev) => prev.filter((acc) => acc.id !== deleteTarget.id));
      setFeedback({
        type: 'success',
        text: `Akun ${deleteTarget.code} — ${deleteTarget.name} berhasil dihapus permanen.`,
      });
      setDeleteTarget(null);
      router.refresh();
    } finally {
      setDeleting(false);
    }
  };

  const columns = [
    { key: 'code', header: 'Kode Akun' },
    { key: 'name', header: 'Nama Akun' },
    {
      key: 'account_type',
      header: 'Kelompok',
      render: (r) => <Badge variant="neutral" showDot={false}>{String(r.account_type).toUpperCase()}</Badge>,
    },
    {
      key: 'normal_balance',
      header: 'Saldo Normal',
      render: (r) => String(r.normal_balance).toUpperCase(),
    },
    {
      key: 'is_payment_method',
      header: 'Metode Bayar Form',
      render: (r) => (
        <Badge variant={r.is_payment_method ? 'primary' : 'neutral'}>
          {r.is_payment_method ? 'Aktif di Form' : 'Internal'}
        </Badge>
      ),
    },
    {
      key: 'is_active',
      header: 'Status',
      render: (r) => (
        <Badge variant={r.is_active !== false ? 'primary' : 'neutral'}>
          {r.is_active !== false ? 'Aktif' : 'Nonaktif'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      align: 'right',
      render: (r) => (
        <div className="flex items-center justify-end gap-1.5">
          {canEdit && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => openEditModal(r)}
              title="Edit Akun COA"
            >
              <Icon name="Pencil" size={13} />
              <span>Edit</span>
            </Button>
          )}
          {canDelete && (
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => setDeleteTarget(r)}
              title="Hapus Akun COA"
            >
              <Icon name="Trash2" size={13} />
              <span>Hapus</span>
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      {feedback.text && (
        <div
          className={`rounded-md border px-3.5 py-2.5 text-xs font-medium ${
            feedback.type === 'danger'
              ? 'border-danger text-danger bg-surface'
              : 'border-border-strong text-text-primary bg-surface'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <Card
        title="Daftar Bagan Akun (Chart of Accounts)"
        subtitle="Sumber tunggal akun buku besar dan metode pembayaran Modul Form"
        actions={
          <div className="flex items-center gap-2">
            <ExportMenu
              moduleId="accounting"
              pagePath="/accounting/coa"
              title="Bagan Akun (Chart of Accounts)"
              filenameBase="bagan-akun-coa"
              columns={[
                { key: 'code', header: 'Kode Akun', widthWeight: 1 },
                { key: 'name', header: 'Nama Akun', widthWeight: 2.2 },
                { key: 'account_type', header: 'Kelompok', widthWeight: 1 },
                { key: 'normal_balance', header: 'Saldo Normal', widthWeight: 1 },
              ]}
              rows={accounts}
            />
            {canWrite && (
              <Button size="sm" onClick={openCreateModal}>
                <Icon name="Plus" size={14} />
                <span>Tambah Akun</span>
              </Button>
            )}
          </div>
        }
      >
        <ResponsiveDataTable columns={columns} rows={accounts} />
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingAccount(null);
        }}
        title={editingAccount ? `Edit Akun COA: ${editingAccount.code}` : 'Tambah Akun COA'}
        description="Centang Metode Pembayaran apabila akun digunakan pada Formulir Publik."
      >
        <form onSubmit={handleSaveAccount} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Nomor Akun"
              required
              placeholder="1-1104"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
            <Input
              label="Nama Akun"
              required
              placeholder="Contoh: Bank Operasional 2"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Select
              label="Kelompok Akun"
              value={accountType}
              options={[
                { value: 'asset', label: 'Aset (Asset)' },
                { value: 'liability', label: 'Liabilitas (Liability)' },
                { value: 'equity', label: 'Ekuitas (Equity)' },
                { value: 'revenue', label: 'Pendapatan (Revenue)' },
                { value: 'expense', label: 'Beban (Expense)' },
                { value: 'budget', label: 'Anggaran (Budget)' },
              ]}
              onChange={(e) => setAccountType(e.target.value)}
            />
            <Select
              label="Saldo Normal"
              value={normalBalance}
              options={[
                { value: 'debit', label: 'Debit' },
                { value: 'credit', label: 'Kredit' },
              ]}
              onChange={(e) => setNormalBalance(e.target.value)}
            />
          </div>

          <div className="space-y-2.5">
            <label className="flex items-center gap-2 text-xs font-medium text-text-primary cursor-pointer">
              <input
                type="checkbox"
                checked={isPaymentMethod}
                onChange={(e) => setIsPaymentMethod(e.target.checked)}
                className="h-4 w-4 accent-accent"
              />
              <span>Tampilkan sebagai Metode Pembayaran pada Formulir Publik</span>
            </label>

            {editingAccount && (
              <label className="flex items-center gap-2 text-xs font-medium text-text-primary cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 accent-accent"
                />
                <span>Akun Aktif (Nonaktifkan jika akun sudah pernah bertransaksi namun tidak dipakai lagi)</span>
              </label>
            )}
          </div>

          {statusMsg && <p className="text-xs font-medium text-danger">{statusMsg}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setModalOpen(false);
                setEditingAccount(null);
              }}
            >
              Batal
            </Button>
            <Button type="submit" size="sm" loading={saving}>
              <Icon name="Check" size={14} />
              <span>{editingAccount ? 'Simpan Perubahan' : 'Simpan Akun'}</span>
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Konfirmasi Hapus Akun COA"
        entityLabel={deleteTarget ? `${deleteTarget.code} — ${deleteTarget.name}` : ''}
        impactItems={[
          'Akun COA akan dihapus secara permanen dari Bagan Akun dan disinkronkan ke perangkat offline.',
          'Penghapusan otomatis ditolak apabila akun sudah digunakan pada Jurnal, Transaksi Finance, Metode Pembayaran, atau Formulir Publik.',
        ]}
        submitting={deleting}
      />
    </div>
  );
}
