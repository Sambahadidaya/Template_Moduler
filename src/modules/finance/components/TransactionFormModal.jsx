'use client';

import { useState } from 'react';
import { Card } from '@ui/Card';
import { Badge } from '@ui/Badge';
import { Modal } from '@ui/Modal';
import { Input } from '@ui/Input';
import { Select } from '@ui/Select';
import { Button } from '@ui/Button';
import { Icon } from '@ui/Icon';
import { ExportMenu } from '@ui/ExportMenu';
import { ConfirmDeleteDialog } from '@ui/ConfirmDeleteDialog';
import { Toast } from '@ui/Toast';
import { PaymentProofPreviewModal } from '@/components/data-display/PaymentProofPreviewModal';
import { ResponsiveDataTable } from '@/components/data-display/ResponsiveDataTable';
import { formatCurrencyIDR, multiplyUnitByQty } from '@/lib/currency';
import { formatDateShort } from '@/lib/date';
import { useFinanceOffline } from '../hooks/useFinanceOffline';
import {
  deleteFinanceTransactionAction,
  previewDeleteImpactAction,
} from '../actions/delete-transaction.action';
import { FinanceAiAssistBox } from '@modules/ai/components/FinanceAiAssistBox';

export function TransactionFormModal({
  open,
  onClose,
  coaAccounts = [],
  submitting = false,
  onSubmitTransaction,
  aiFinanceHelperEnabled = false,
  aiFinanceHelperAutoFill = false,
}) {
  const paymentCoas = coaAccounts.filter((c) => c.is_payment_method);
  const counterpartCoas = coaAccounts.filter((c) => !c.is_payment_method && c.account_type !== 'budget');

  const [form, setForm] = useState({
    direction: 'in',
    qty: '1',
    unit_amount: '250000',
    payment_coa_id: paymentCoas[0]?.id || coaAccounts[0]?.id || '',
    counterpart_coa_id: counterpartCoas[0]?.id || coaAccounts[1]?.id || '',
    payer_or_payee: '',
    reference_title: '',
    notes: '',
  });
  const [errorMsg, setErrorMsg] = useState('');

  const previewTotal = multiplyUnitByQty(form.unit_amount || 0, form.qty || 1);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    const res = await onSubmitTransaction(form);
    if (!res?.ok) {
      setErrorMsg(res?.error || 'Gagal menyimpan transaksi.');
      return;
    }
    setForm((p) => ({ ...p, payer_or_payee: '', reference_title: '', notes: '' }));
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Catat Transaksi Kas Manual"
      description="Mendukung penyimpanan ke server maupun antrean offline WatermelonDB."
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        {aiFinanceHelperEnabled && (
          <FinanceAiAssistBox
            coaAccounts={coaAccounts}
            defaultOpen={aiFinanceHelperAutoFill}
            onApplyDraft={(draft) =>
              setForm((prev) => ({
                ...prev,
                direction: draft.direction || prev.direction,
                qty: String(draft.qty || 1),
                unit_amount: String(draft.unit_amount ?? prev.unit_amount),
                payment_coa_id: draft.payment_coa_id || prev.payment_coa_id,
                counterpart_coa_id: draft.counterpart_coa_id || prev.counterpart_coa_id,
                payer_or_payee: draft.payer_or_payee || prev.payer_or_payee,
                reference_title: draft.reference_title || prev.reference_title,
                notes: draft.notes || prev.notes,
              }))
            }
          />
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Select
            label="Arah Kas"
            value={form.direction}
            options={[
              { value: 'in', label: 'Pemasukan (Cash In)' },
              { value: 'out', label: 'Pengeluaran (Cash Out)' },
            ]}
            onChange={(e) => setForm((p) => ({ ...p, direction: e.target.value }))}
          />
          <Input
            label="Kuantitas (Qty)"
            type="number"
            min={1}
            max={32767}
            required
            value={form.qty}
            onChange={(e) => setForm((p) => ({ ...p, qty: e.target.value }))}
          />
          <Input
            label="Nominal Satuan"
            type="number"
            min={0}
            step="0.01"
            required
            value={form.unit_amount}
            onChange={(e) => setForm((p) => ({ ...p, unit_amount: e.target.value }))}
          />
        </div>

        <div className="rounded-md border border-border-strong bg-surface-muted px-3.5 py-2 flex items-center justify-between text-xs">
          <span className="text-text-secondary">Total Nominal</span>
          <strong className="font-mono text-sm text-text-primary">
            {formatCurrencyIDR(previewTotal)}
          </strong>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Select
            label="Akun Kas / Bank (COA)"
            value={form.payment_coa_id}
            options={paymentCoas.map((c) => ({
              value: c.id,
              label: `${c.code} — ${c.name}`,
            }))}
            onChange={(e) => setForm((p) => ({ ...p, payment_coa_id: e.target.value }))}
          />
          <Select
            label="Akun Lawan"
            value={form.counterpart_coa_id}
            options={counterpartCoas.map((c) => ({
              value: c.id,
              label: `${c.code} — ${c.name}`,
            }))}
            onChange={(e) => setForm((p) => ({ ...p, counterpart_coa_id: e.target.value }))}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            label={form.direction === 'in' ? 'Diterima Dari' : 'Dibayarkan Kepada'}
            required
            placeholder="Nama lengkap / instansi"
            value={form.payer_or_payee}
            onChange={(e) => setForm((p) => ({ ...p, payer_or_payee: e.target.value }))}
          />
          <Input
            label="Keperluan"
            required
            placeholder="Uraian transaksi"
            value={form.reference_title}
            onChange={(e) => setForm((p) => ({ ...p, reference_title: e.target.value }))}
          />
        </div>

        <Input
          label="Catatan (Opsional)"
          placeholder="Nomor referensi bank"
          value={form.notes}
          onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
        />

        {errorMsg && <p className="text-xs font-medium text-danger">{errorMsg}</p>}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" size="sm" loading={submitting}>
            <Icon name="Check" size={14} />
            <span>Simpan</span>
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function TransactionsLedgerSection({
  initialTransactions = [],
  coaAccounts = [],
  aiFinanceHelperEnabled = false,
  aiFinanceHelperAutoFill = false,
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [proofModalTx, setProofModalTx] = useState(null);
  const { isOnline, transactions, submitting, recordTransaction, removeTransaction } =
    useFinanceOffline(initialTransactions);

  const [deleteDialog, setDeleteDialog] = useState({
    open: false,
    target: null,
    entityLabel: '',
    impactItems: [],
    loadingImpact: false,
    deleting: false,
  });
  const [toast, setToast] = useState({ open: false, type: 'success', title: '', message: '' });

  const openDeleteConfirmation = async (row) => {
    setDeleteDialog({
      open: true,
      target: row,
      entityLabel: `${row.transaction_number} (${row.payer_or_payee})`,
      impactItems: [],
      loadingImpact: true,
      deleting: false,
    });

    const preview = await previewDeleteImpactAction({
      kind: 'finance_transaction',
      id: row.id,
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
      const res = await deleteFinanceTransactionAction({
        transaction_id: target.id,
      });

      if (!res?.ok) {
        setToast({
          open: true,
          type: 'error',
          title: 'Gagal Menghapus Transaksi',
          message: res?.error || 'Terjadi kesalahan saat menghapus transaksi.',
        });
        setDeleteDialog((prev) => ({ ...prev, deleting: false }));
        return;
      }

      await removeTransaction(target.id);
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
        title: 'Transaksi Dihapus Permanen',
        message: `Transaksi ${target.transaction_number} beserta jurnal & entitas terkait telah dihapus.`,
      });
    } finally {
      setDeleteDialog((prev) => ({ ...prev, deleting: false }));
    }
  };

  const columns = [
    { key: 'transaction_number', header: 'No. Transaksi' },
    {
      key: 'receipt_number',
      header: 'No. Kwitansi',
      render: (r) => r.receipt_number || '-',
    },
    { key: 'payer_or_payee', header: 'Pihak Terkait' },
    { key: 'reference_title', header: 'Keperluan' },
    { key: 'qty', header: 'Qty', align: 'center' },
    {
      key: 'direction',
      header: 'Arus',
      render: (r) => (
        <Badge variant={r.direction === 'in' ? 'primary' : 'neutral'}>
          {r.direction === 'in' ? 'Masuk' : 'Keluar'}
        </Badge>
      ),
    },
    {
      key: 'amount',
      header: 'Nominal',
      align: 'right',
      render: (r) => formatCurrencyIDR(r.amount),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <Badge variant={r.status === 'valid' ? 'primary' : r.status === 'rejected' ? 'danger' : 'neutral'}>
          {String(r.status).toUpperCase()}
        </Badge>
      ),
    },
    {
      key: 'proof',
      header: 'Bukti',
      align: 'center',
      render: (r) =>
        r.proof_storage_path ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setProofModalTx(r)}
          >
            <Icon name="Image" size={13} />
            <span>Bukti</span>
          </Button>
        ) : (
          <span className="text-xs text-text-muted">-</span>
        ),
    },
    {
      key: 'created_at',
      header: 'Tanggal',
      render: (r) => formatDateShort(r.created_at),
    },
    {
      key: 'actions',
      header: 'Aksi',
      align: 'right',
      render: (r) => (
        <Button
          variant="danger"
          size="icon"
          disabled={!isOnline}
          title={isOnline ? 'Hapus transaksi & jurnal terkait' : 'Hapus hanya tersedia saat online'}
          onClick={() => openDeleteConfirmation(r)}
        >
          <Icon name="Trash2" size={14} />
        </Button>
      ),
    },
  ];

  const exportRows = transactions.map((t) => ({
    transaction_number: t.transaction_number,
    receipt_number: t.receipt_number || '-',
    payer_or_payee: t.payer_or_payee,
    reference_title: t.reference_title,
    direction: t.direction === 'in' ? 'Cash In' : 'Cash Out',
    qty: t.qty,
    amount: t.amount,
    status: String(t.status || '').toUpperCase(),
    created_at: formatDateShort(t.created_at),
    proof_storage_path: t.proof_storage_path || null,
  }));

  return (
    <div className="space-y-4">
      <Card
        title="Buku Transaksi Kas & Bank"
        subtitle="Penomoran sequence TRX, KWT, dan INV serta sinkronisasi dengan Jurnal Akuntansi"
        actions={
          <div className="flex items-center gap-2">
            <ExportMenu
              moduleId="finance"
              pagePath="/finance/transactions"
              title="Daftar Transaksi Kas & Bank"
              filenameBase="transaksi-keuangan"
              columns={[
                { key: 'transaction_number', header: 'No. Transaksi', widthWeight: 1.4 },
                { key: 'receipt_number', header: 'No. Kwitansi', widthWeight: 1.4 },
                { key: 'payer_or_payee', header: 'Pihak Terkait', widthWeight: 1.6 },
                { key: 'reference_title', header: 'Keperluan', widthWeight: 2 },
                { key: 'direction', header: 'Arus', widthWeight: 0.9 },
                { key: 'qty', header: 'Qty', align: 'center', isNumeric: true, widthWeight: 0.6 },
                { key: 'amount', header: 'Nominal', align: 'right', isNumeric: true, widthWeight: 1.4 },
                { key: 'status', header: 'Status', widthWeight: 0.8 },
                { key: 'proof_attachment', header: 'Lampiran Bukti', isAttachmentLink: true, widthWeight: 1.2 },
              ]}
              rows={exportRows}
            />
            <Button size="sm" onClick={() => setModalOpen(true)}>
              <Icon name="Plus" size={14} />
              <span>Input Manual</span>
            </Button>
          </div>
        }
      >
        <ResponsiveDataTable columns={columns} rows={transactions} />
      </Card>

      <TransactionFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        coaAccounts={coaAccounts}
        submitting={submitting}
        onSubmitTransaction={recordTransaction}
        aiFinanceHelperEnabled={aiFinanceHelperEnabled}
        aiFinanceHelperAutoFill={aiFinanceHelperAutoFill}
      />

      <PaymentProofPreviewModal
        open={Boolean(proofModalTx)}
        onClose={() => setProofModalTx(null)}
        storagePath={proofModalTx?.proof_storage_path || ''}
        title={`Bukti Transfer — ${proofModalTx?.transaction_number || ''}`}
        subtitle={`${proofModalTx?.payer_or_payee || ''} · ${formatCurrencyIDR(proofModalTx?.amount || 0)}`}
        moduleId="finance"
        pagePath="/finance/transactions"
      />

      <ConfirmDeleteDialog
        open={deleteDialog.open}
        onClose={() =>
          setDeleteDialog((prev) => ({ ...prev, open: false, target: null }))
        }
        onConfirm={handleConfirmDelete}
        title="Peringatan Hapus Transaksi Finance"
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
    </div>
  );
}
