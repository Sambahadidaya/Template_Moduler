'use client';

import { useState } from 'react';
import { Card } from '@ui/Card';
import { Button } from '@ui/Button';
import { Badge } from '@ui/Badge';
import { Icon } from '@ui/Icon';
import { ExportMenu } from '@ui/ExportMenu';
import { ConfirmDeleteDialog } from '@ui/ConfirmDeleteDialog';
import { PaymentProofPreviewModal } from '@/components/data-display/PaymentProofPreviewModal';
import { ResponsiveDataTable } from '@/components/data-display/ResponsiveDataTable';
import { formatCurrencyIDR } from '@/lib/currency';
import { formatDateTimeWIB } from '@/lib/date';
import { generateIdempotencyKey } from '@/lib/id-generator';
import { verifyPaymentSubmissionAction } from '../actions/verify-payment.action';
import { previewDeleteImpactAction } from '../actions/delete-transaction.action';
import { deleteFormSubmissionAction } from '@modules/form/actions/delete-submission.action';

export function PendingQueueTable({ initialItems = [] }) {
  const [items, setItems] = useState(initialItems);
  const [processingId, setProcessingId] = useState(null);
  const [proofModalRow, setProofModalRow] = useState(null);
  const [feedback, setFeedback] = useState({ type: '', text: '' });
  const [deleteDialog, setDeleteDialog] = useState({
    open: false,
    target: null,
    entityLabel: '',
    impactItems: [],
    loadingImpact: false,
    deleting: false,
  });

  const handleDecision = async (row, decision) => {
    setProcessingId(row.id);
    setFeedback({ type: '', text: '' });
    try {
      const res = await verifyPaymentSubmissionAction({
        submission_id: row.id,
        idempotency_key: generateIdempotencyKey(`ver_${row.id.slice(0, 8)}`),
        decision,
        notes:
          decision === 'valid'
            ? 'Bukti pembayaran sesuai mutasi rekening.'
            : 'Bukti pembayaran tidak sesuai.',
      });

      if (!res.ok) {
        setFeedback({ type: 'danger', text: res.error });
        return;
      }

      setItems((prev) => prev.filter((item) => item.id !== row.id));
      setFeedback({
        type: 'success',
        text:
          decision === 'valid'
            ? `Pembayaran ${row.submission_number} disetujui (${res.result?.receipt_number || 'Valid'}).`
            : `Pembayaran ${row.submission_number} ditolak.`,
      });
    } finally {
      setProcessingId(null);
    }
  };

  const openDeleteModal = async (row) => {
    setDeleteDialog({
      open: true,
      target: row,
      entityLabel: `${row.submission_number} (${row.respondent_name})`,
      impactItems: [],
      loadingImpact: true,
      deleting: false,
    });

    const preview = await previewDeleteImpactAction({
      kind: 'form_submission',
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
      const res = await deleteFormSubmissionAction({
        submission_id: target.id,
      });

      if (!res?.ok) {
        setFeedback({ type: 'danger', text: res?.error || 'Gagal menghapus antrean.' });
        setDeleteDialog((prev) => ({ ...prev, deleting: false }));
        return;
      }

      setItems((prev) => prev.filter((item) => item.id !== target.id));
      setFeedback({
        type: 'success',
        text: `Data pengiriman ${target.submission_number} beserta berkas bukti telah dihapus permanen.`,
      });
      setDeleteDialog({
        open: false,
        target: null,
        entityLabel: '',
        impactItems: [],
        loadingImpact: false,
        deleting: false,
      });
    } finally {
      setDeleteDialog((prev) => ({ ...prev, deleting: false }));
    }
  };

  const columns = [
    { key: 'submission_number', header: 'No. Registrasi' },
    {
      key: 'respondent_name',
      header: 'Responden & Formulir',
      render: (r) => (
        <div>
          <p className="font-medium text-text-primary">{r.respondent_name}</p>
          <p className="text-[11px] text-text-muted">{r.form_title}</p>
        </div>
      ),
    },
    { key: 'payment_method_name', header: 'Metode Bayar' },
    { key: 'qty', header: 'Qty', align: 'center' },
    {
      key: 'amount',
      header: 'Nominal Bersih',
      align: 'right',
      render: (r) => (
        <div className="text-right">
          <p className="font-mono font-semibold text-text-primary">
            {formatCurrencyIDR(r.amount)}
          </p>
          {Number(r.discount_amount || 0) > 0 && (
            <p className="text-[10px] text-text-muted">
              Diskon {formatCurrencyIDR(r.discount_amount)}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'proof',
      header: 'Bukti Bayar',
      align: 'center',
      render: (r) =>
        r.proof_storage_path ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setProofModalRow(r)}
          >
            <Icon name="Image" size={13} />
            <span>Lihat Bukti</span>
          </Button>
        ) : (
          <span className="text-[11px] text-text-muted">Tanpa Bukti</span>
        ),
    },
    {
      key: 'submitted_at',
      header: 'Waktu Kirim',
      render: (r) => formatDateTimeWIB(r.submitted_at),
    },
    {
      key: 'actions',
      header: 'Verifikasi / Aksi',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1.5">
          <Button
            size="sm"
            loading={processingId === r.id}
            onClick={() => handleDecision(r, 'valid')}
          >
            <Icon name="Check" size={13} />
            <span>Validasi</span>
          </Button>
          <Button
            variant="danger"
            size="sm"
            disabled={processingId === r.id}
            onClick={() => handleDecision(r, 'rejected')}
          >
            <Icon name="X" size={13} />
            <span>Tolak</span>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            disabled={processingId === r.id}
            title="Hapus permanen dari antrean & responden"
            onClick={() => openDeleteModal(r)}
          >
            <Icon name="Trash2" size={14} className="text-danger" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <Card
        title="Antrean Verifikasi Bukti Pembayaran"
        subtitle="Periksa foto bukti transfer, lalu setujui Valid untuk menambah saldo kas dan memposting Jurnal Umum otomatis"
        actions={
          <div className="flex items-center gap-2">
            <Badge variant="neutral">{items.length} Pending</Badge>
            <ExportMenu
              moduleId="finance"
              pagePath="/finance/pending"
              title="Antrean Verifikasi Pembayaran"
              filenameBase="antrean-verifikasi"
              columns={[
                { key: 'submission_number', header: 'No. Registrasi', widthWeight: 1.3 },
                { key: 'respondent_name', header: 'Responden', widthWeight: 1.5 },
                { key: 'form_title', header: 'Formulir', widthWeight: 1.6 },
                { key: 'payment_method_name', header: 'Metode Bayar', widthWeight: 1.3 },
                { key: 'qty', header: 'Qty', align: 'center', isNumeric: true, widthWeight: 0.5 },
                { key: 'amount', header: 'Nominal', align: 'right', isNumeric: true, widthWeight: 1.2 },
                { key: 'proof_attachment', header: 'Lampiran Bukti', isAttachmentLink: true, widthWeight: 1.2 },
              ]}
              rows={items}
            />
          </div>
        }
      >
        {feedback.text && (
          <div
            className={`mb-3 rounded-md border px-3.5 py-2 text-xs font-medium ${
              feedback.type === 'danger'
                ? 'border-danger text-danger bg-surface'
                : 'border-border-strong text-text-primary bg-surface'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <ResponsiveDataTable
          columns={columns}
          rows={items}
          emptyMessage="Tidak ada bukti pembayaran yang menunggu verifikasi."
        />
      </Card>

      <PaymentProofPreviewModal
        open={Boolean(proofModalRow)}
        onClose={() => setProofModalRow(null)}
        storagePath={proofModalRow?.proof_storage_path || ''}
        title={`Bukti Transfer — ${proofModalRow?.submission_number || ''}`}
        subtitle={`${proofModalRow?.respondent_name || ''} · ${formatCurrencyIDR(proofModalRow?.amount || 0)}`}
        moduleId="finance"
        pagePath="/finance/pending"
      />

      <ConfirmDeleteDialog
        open={deleteDialog.open}
        onClose={() =>
          setDeleteDialog((prev) => ({ ...prev, open: false, target: null }))
        }
        onConfirm={handleConfirmDelete}
        title="Peringatan Hapus Pengiriman Responden"
        entityLabel={deleteDialog.entityLabel}
        impactItems={deleteDialog.impactItems}
        loadingImpact={deleteDialog.loadingImpact}
        submitting={deleteDialog.deleting}
      />
    </>
  );
}
