'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Card } from '@ui/Card';
import { Badge } from '@ui/Badge';
import { Button } from '@ui/Button';
import { Icon } from '@ui/Icon';
import { Modal } from '@ui/Modal';
import { ExportMenu } from '@ui/ExportMenu';
import { ConfirmDeleteDialog } from '@ui/ConfirmDeleteDialog';
import { Toast } from '@ui/Toast';
import { PaymentProofPreviewModal } from '@/components/data-display/PaymentProofPreviewModal';
import { ResponsiveDataTable } from '@/components/data-display/ResponsiveDataTable';
import { formatCurrencyIDR } from '@/lib/currency';
import { formatDateTimeWIB } from '@/lib/date';
import { previewDeleteImpactAction } from '@modules/finance/actions/delete-transaction.action';
import { deleteFormSubmissionAction } from '../actions/delete-submission.action';

function summarizeMembersFromAnswers(answersJson) {
  if (!answersJson || typeof answersJson !== 'object') return '-';
  const memberLists = Object.values(answersJson).filter(
    (v) => Array.isArray(v) && v.length > 0 && typeof v[0] === 'object'
  );
  if (memberLists.length === 0) return '-';

  const allItems = memberLists.flat();
  if (allItems.length === 0) return '-';

  const names = allItems
    .map((m) => {
      if (!m || typeof m !== 'object') return '';
      const firstVal = Object.values(m).find((val) => typeof val === 'string' && val.trim());
      return firstVal ? String(firstVal).trim() : '';
    })
    .filter(Boolean);

  if (names.length === 0) return `${allItems.length} Anggota`;
  return `${allItems.length} Anggota (${names.slice(0, 3).join(', ')}${names.length > 3 ? ', ...' : ''})`;
}

export function ResponsesTable({
  initialResponses = [],
  formFields = [],
  showFormColumnLink = true,
  isStandardForm = false,
  onDeletedSubmission = null,
}) {
  const [responses, setResponses] = useState(initialResponses);
  const [detailRow, setDetailRow] = useState(null);
  const [proofModalRow, setProofModalRow] = useState(null);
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
    setResponses(initialResponses);
  }, [initialResponses]);

  const fieldLabelMap = useMemo(() => {
    const m = new Map();
    for (const fld of formFields || []) {
      m.set(fld.field_key, fld.label);
    }
    return m;
  }, [formFields]);

  const openDeleteModal = async (row) => {
    setDeleteDialog({
      open: true,
      target: row,
      entityLabel: `${row.submission_number} — ${row.respondent_name}`,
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
        setToast({
          open: true,
          type: 'error',
          title: 'Gagal Menghapus Responden',
          message: res?.error || 'Terjadi kesalahan saat menghapus responden.',
        });
        setDeleteDialog((prev) => ({ ...prev, deleting: false }));
        return;
      }

      setResponses((prev) => prev.filter((item) => item.id !== target.id));
      if (typeof onDeletedSubmission === 'function') {
        onDeletedSubmission(target.id);
      }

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
        title: 'Data Responden Dihapus Permanen',
        message: `${target.submission_number} beserta transaksi Finance & Jurnal terkait telah dihapus.`,
      });
    } finally {
      setDeleteDialog((prev) => ({ ...prev, deleting: false }));
    }
  };

  const columns = [
    { key: 'submission_number', header: 'No. Registrasi' },
    { key: 'respondent_name', header: 'Nama Responden' },
    ...(showFormColumnLink
      ? [
          {
            key: 'form_title',
            header: 'Formulir',
            render: (r) =>
              r.form_id ? (
                <Link
                  href={`/form/responses/${r.form_id}`}
                  className="font-medium text-accent hover:underline"
                  title="Buka halaman responden & analitik khusus formulir ini"
                >
                  {r.form_title}
                </Link>
              ) : (
                <span>{r.form_title}</span>
              ),
          },
        ]
      : []),
    {
      key: 'members_summary',
      header: 'Anggota / Detail',
      render: (r) => (
        <span className="text-xs text-text-secondary">
          {summarizeMembersFromAnswers(r.answers_json)}
        </span>
      ),
    },
    ...(!isStandardForm
      ? [
          {
            key: 'payment_method_name',
            header: 'Metode Bayar',
            render: (r) => (r.form_type === 'standard' ? '—' : r.payment_method_name || '-'),
          },
          {
            key: 'qty',
            header: 'Qty',
            align: 'center',
            render: (r) => (r.form_type === 'standard' ? '—' : r.qty),
          },
          {
            key: 'amount',
            header: 'Nominal',
            align: 'right',
            render: (r) =>
              r.form_type === 'standard' ? (
                <span className="text-xs text-text-muted">Tanpa Biaya</span>
              ) : (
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
              r.form_type === 'standard' ? (
                <span className="text-[11px] text-text-muted">—</span>
              ) : r.proof_storage_path ? (
                <Button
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
            key: 'status',
            header: 'Status',
            render: (r) =>
              r.form_type === 'standard' ? (
                <Badge variant="neutral">TERKIRIM</Badge>
              ) : (
                <Badge
                  variant={
                    r.status === 'valid'
                      ? 'primary'
                      : r.status === 'rejected'
                        ? 'danger'
                        : 'neutral'
                  }
                >
                  {String(r.status).toUpperCase()}
                </Badge>
              ),
          },
        ]
      : []),
    {
      key: 'submitted_at',
      header: 'Waktu Kirim',
      render: (r) => formatDateTimeWIB(r.submitted_at),
    },
    {
      key: 'actions',
      header: 'Aksi',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1">
          <Button
            variant="secondary"
            size="icon"
            title="Lihat rincian jawaban & daftar anggota"
            onClick={() => setDetailRow(r)}
          >
            <Icon name="Eye" size={14} />
          </Button>
          <Button
            variant="danger"
            size="icon"
            title="Hapus permanen beserta data Finance & Jurnal terkait"
            onClick={() => openDeleteModal(r)}
          >
            <Icon name="Trash2" size={14} />
          </Button>
        </div>
      ),
    },
  ];

  const exportRows = responses.map((r) => ({
    submission_number: r.submission_number,
    respondent_name: r.respondent_name,
    respondent_email: r.respondent_email || '-',
    form_title: r.form_title,
    members_summary: summarizeMembersFromAnswers(r.answers_json),
    payment_method_name: r.payment_method_name,
    qty: r.qty,
    amount: r.amount,
    status: String(r.status || '').toUpperCase(),
    proof_storage_path: r.proof_storage_path || null,
  }));

  return (
    <>
      <Card
        title="Daftar Pengiriman Responden"
        subtitle={
          isStandardForm
            ? 'Daftar jawaban responden yang masuk untuk formulir ini, siap diekspor ke PDF/Excel'
            : "Klik 'Lihat Bukti' untuk memeriksa bukti transfer, atau cetak PDF/Excel lengkap dengan tautan lampiran"
        }
        actions={
          <ExportMenu
            moduleId="form"
            pagePath="/form"
            title="Data Responden Formulir"
            filenameBase="responden-formulir"
            columns={
              isStandardForm
                ? [
                    { key: 'submission_number', header: 'No. Registrasi', widthWeight: 1.3 },
                    { key: 'respondent_name', header: 'Responden', widthWeight: 1.8 },
                    { key: 'respondent_email', header: 'Email', widthWeight: 1.6 },
                    { key: 'members_summary', header: 'Daftar Anggota', widthWeight: 1.7 },
                  ]
                : [
                    { key: 'submission_number', header: 'No. Registrasi', widthWeight: 1.3 },
                    { key: 'respondent_name', header: 'Responden', widthWeight: 1.5 },
                    { key: 'form_title', header: 'Formulir', widthWeight: 1.6 },
                    { key: 'members_summary', header: 'Daftar Anggota', widthWeight: 1.7 },
                    { key: 'payment_method_name', header: 'Metode Bayar', widthWeight: 1.2 },
                    { key: 'qty', header: 'Qty', align: 'center', isNumeric: true, widthWeight: 0.5 },
                    { key: 'amount', header: 'Nominal', align: 'right', isNumeric: true, widthWeight: 1.2 },
                    { key: 'status', header: 'Status', widthWeight: 0.8 },
                    { key: 'proof_attachment', header: 'Lampiran Bukti', isAttachmentLink: true, widthWeight: 1.2 },
                  ]
            }
            rows={exportRows}
          />
        }
      >
        <ResponsiveDataTable
          columns={columns}
          rows={responses}
          emptyMessage="Belum ada data responden masuk sesuai filter saat ini."
        />
      </Card>

      {/* Modal Detail Jawaban & Daftar Anggota */}
      <Modal
        open={Boolean(detailRow)}
        onClose={() => setDetailRow(null)}
        title={`Rincian Responden: ${detailRow?.submission_number || ''}`}
        description={`${detailRow?.respondent_name || ''} · ${detailRow?.form_title || ''}`}
        maxWidthClass="max-w-xl"
        footer={
          <>
            {detailRow?.proof_storage_path && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  const row = detailRow;
                  setDetailRow(null);
                  setProofModalRow(row);
                }}
              >
                <Icon name="Image" size={13} />
                <span>Lihat Bukti Transfer</span>
              </Button>
            )}
            <Button size="sm" onClick={() => setDetailRow(null)}>
              Tutup
            </Button>
          </>
        }
      >
        {detailRow && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2 rounded-md border border-border-subtle bg-surface-muted p-3">
              <div>
                <p className="text-text-muted">Email</p>
                <p className="font-medium text-text-primary">{detailRow.respondent_email || '-'}</p>
              </div>
              {detailRow.form_type === 'standard' ? (
                <div>
                  <p className="text-text-muted">Jenis Formulir</p>
                  <p className="font-medium text-text-primary">Formulir Biasa (Tanpa Pembayaran)</p>
                </div>
              ) : (
                <div>
                  <p className="text-text-muted">Nominal & Metode</p>
                  <p className="font-mono font-semibold text-text-primary">
                    {formatCurrencyIDR(detailRow.amount)} ({detailRow.payment_method_name})
                  </p>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <p className="font-semibold text-text-primary">Isian Pertanyaan & Anggota:</p>
              {Object.entries(detailRow.answers_json || {}).length === 0 ? (
                <p className="text-text-muted">Tidak ada isian tambahan.</p>
              ) : (
                Object.entries(detailRow.answers_json || {}).map(([key, val]) => {
                  const readableLabel = fieldLabelMap.get(key) || key;
                  const isMembersArray =
                    Array.isArray(val) && val.length > 0 && typeof val[0] === 'object';
                  const isSimpleArray =
                    Array.isArray(val) && (val.length === 0 || typeof val[0] !== 'object');

                  return (
                    <div
                      key={key}
                      className="rounded-md border border-border-subtle bg-surface p-2.5 space-y-1.5"
                    >
                      <p className="text-[11px] font-semibold text-text-secondary">
                        {readableLabel}
                      </p>
                      {isMembersArray ? (
                        <div className="space-y-1.5">
                          {val.map((memberItem, mIdx) => (
                            <div
                              key={mIdx}
                              className="rounded border border-border-subtle bg-surface-muted px-2.5 py-1.5"
                            >
                              <p className="font-semibold text-text-primary">
                                Anggota #{mIdx + 1}
                              </p>
                              <ul className="mt-1 space-y-0.5 text-text-secondary">
                                {Object.entries(memberItem).map(([sk, sv]) => (
                                  <li key={sk}>
                                    <span className="font-medium">{sk}:</span> {String(sv || '-')}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ))}
                        </div>
                      ) : isSimpleArray ? (
                        <p className="text-text-primary">{val.join(', ') || '-'}</p>
                      ) : (
                        <p className="text-text-primary">{String(val ?? '-')}</p>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </Modal>

      <PaymentProofPreviewModal
        open={Boolean(proofModalRow)}
        onClose={() => setProofModalRow(null)}
        storagePath={proofModalRow?.proof_storage_path || ''}
        title={`Bukti Transfer — ${proofModalRow?.submission_number || ''}`}
        subtitle={`${proofModalRow?.respondent_name || ''} · ${formatCurrencyIDR(proofModalRow?.amount || 0)}`}
        moduleId="form"
        pagePath="/form"
      />

      <ConfirmDeleteDialog
        open={deleteDialog.open}
        onClose={() =>
          setDeleteDialog((prev) => ({ ...prev, open: false, target: null }))
        }
        onConfirm={handleConfirmDelete}
        title="Peringatan Hapus Data Responden Berantai"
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
