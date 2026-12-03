'use client';

import { useEffect, useState } from 'react';
import { Card } from '@ui/Card';
import { Modal } from '@ui/Modal';
import { Button } from '@ui/Button';
import { Badge } from '@ui/Badge';
import { Icon } from '@ui/Icon';
import { ExportMenu } from '@ui/ExportMenu';
import { PaymentProofPreviewModal } from '@/components/data-display/PaymentProofPreviewModal';
import { ResponsiveDataTable } from '@/components/data-display/ResponsiveDataTable';
import { formatCurrencyIDR } from '@/lib/currency';
import { generatePrintableDocumentAction } from '../actions/document-print.action';

export function base64ToPdfBlobUrl(base64Pdf) {
  if (!base64Pdf) return '';
  const byteChars = window.atob(base64Pdf);
  const byteArray = new Uint8Array(byteChars.length);
  for (let i = 0; i < byteChars.length; i += 1) {
    byteArray[i] = byteChars.charCodeAt(i);
  }
  const blob = new Blob([byteArray], { type: 'application/pdf' });
  return URL.createObjectURL(blob);
}

export function PrintPreviewDialog({
  open,
  onClose,
  documentData,
}) {
  const [blobUrl, setBlobUrl] = useState('');

  useEffect(() => {
    if (!open || !documentData?.base64Pdf) {
      setBlobUrl('');
      return undefined;
    }

    const generatedUrl = base64ToPdfBlobUrl(documentData.base64Pdf);
    setBlobUrl(generatedUrl);

    return () => {
      if (generatedUrl) {
        URL.revokeObjectURL(generatedUrl);
      }
    };
  }, [open, documentData]);

  if (!open || !documentData) return null;

  const handleDownload = () => {
    if (!blobUrl) return;
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = `${documentData.documentNumber || 'dokumen'}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleOpenNewTab = () => {
    if (!blobUrl) return;
    window.open(blobUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Pratinjau Dokumen: ${documentData.documentNumber}`}
      description="Dilengkapi tanda tangan kriptografi QR HMAC-SHA256"
      maxWidthClass="max-w-4xl"
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Tutup
          </Button>
          <Button variant="secondary" size="sm" onClick={handleOpenNewTab} disabled={!blobUrl}>
            <Icon name="ExternalLink" size={14} />
            <span>Buka di Tab Baru</span>
          </Button>
          <Button size="sm" onClick={handleDownload} disabled={!blobUrl}>
            <Icon name="Download" size={14} />
            <span>Unduh PDF</span>
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-subtle bg-surface-muted px-3 py-2 text-xs">
          <span className="text-text-secondary">
            Segel QR: <code className="font-mono">{documentData.qrSignature}</code>
          </span>
          <Badge variant="success">Terverifikasi</Badge>
        </div>

        {blobUrl ? (
          <iframe
            title="Pratinjau PDF"
            src={blobUrl}
            className="h-[460px] w-full rounded-lg border border-border-strong bg-surface"
          />
        ) : (
          <div className="flex h-[320px] items-center justify-center rounded-lg border border-dashed border-border-strong bg-surface-muted text-xs text-text-muted">
            Menyiapkan dokumen pratinjau PDF...
          </div>
        )}
      </div>
    </Modal>
  );
}

export function DocumentPrintCenter({ transactions = [] }) {
  const [previewDoc, setPreviewDoc] = useState(null);
  const [proofModalTx, setProofModalTx] = useState(null);
  const [loadingKey, setLoadingKey] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const validTransactions = transactions.filter((t) => t.status === 'valid');

  const handlePrint = async (tx, docType) => {
    const key = `${tx.id}_${docType}`;
    setLoadingKey(key);
    setErrorMsg('');
    try {
      const res = await generatePrintableDocumentAction({
        transaction_id: tx.id,
        document_type: docType,
      });
      if (!res.ok) {
        setErrorMsg(res.error || 'Gagal membuat PDF.');
        return;
      }
      setPreviewDoc(res);
    } finally {
      setLoadingKey('');
    }
  };

  const columns = [
    { key: 'receipt_number', header: 'No. Kwitansi (Sequence)' },
    { key: 'invoice_number', header: 'No. Invoice (Sequence)' },
    { key: 'payer_or_payee', header: 'Nama Pembayar / Penerima' },
    { key: 'reference_title', header: 'Keperluan' },
    {
      key: 'amount',
      header: 'Nominal',
      align: 'right',
      render: (r) => formatCurrencyIDR(r.amount),
    },
    {
      key: 'proof',
      header: 'Bukti',
      align: 'center',
      render: (r) =>
        r.proof_storage_path ? (
          <Button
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
      key: 'actions',
      header: 'Cetak Dokumen PDF',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1.5">
          <Button
            variant="secondary"
            size="sm"
            loading={loadingKey === `${r.id}_kwitansi`}
            onClick={() => handlePrint(r, 'kwitansi')}
          >
            <Icon name="Receipt" size={13} />
            <span>Kwitansi</span>
          </Button>
          <Button
            variant="secondary"
            size="sm"
            loading={loadingKey === `${r.id}_invoice`}
            onClick={() => handlePrint(r, 'invoice')}
          >
            <Icon name="Printer" size={13} />
            <span>Invoice</span>
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <Card
        title="Pusat Cetak Kwitansi & Invoice Resmi"
        subtitle="Menggunakan tata letak Desainer Template Setting dan QR HMAC-SHA256"
        actions={
          <ExportMenu
            moduleId="finance"
            pagePath="/finance/documents"
            title="Rekapitulasi Kwitansi & Invoice Resmi"
            filenameBase="daftar-kwitansi-invoice"
            columns={[
              { key: 'receipt_number', header: 'No. Kwitansi', widthWeight: 1.4 },
              { key: 'invoice_number', header: 'No. Invoice', widthWeight: 1.4 },
              { key: 'payer_or_payee', header: 'Pembayar / Penerima', widthWeight: 1.8 },
              { key: 'reference_title', header: 'Keperluan', widthWeight: 2 },
              { key: 'amount', header: 'Nominal', align: 'right', isNumeric: true, widthWeight: 1.4 },
              { key: 'proof_attachment', header: 'Lampiran Bukti', isAttachmentLink: true, widthWeight: 1.2 },
            ]}
            rows={validTransactions}
          />
        }
      >
        {errorMsg && <p className="mb-3 text-xs font-medium text-danger">{errorMsg}</p>}
        <ResponsiveDataTable columns={columns} rows={validTransactions} />
      </Card>

      <PaymentProofPreviewModal
        open={Boolean(proofModalTx)}
        onClose={() => setProofModalTx(null)}
        storagePath={proofModalTx?.proof_storage_path || ''}
        title={`Bukti Pembayaran — ${proofModalTx?.receipt_number || proofModalTx?.transaction_number || ''}`}
        subtitle={proofModalTx?.payer_or_payee || ''}
        moduleId="finance"
        pagePath="/finance/documents"
      />

      <PrintPreviewDialog
        open={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        documentData={previewDoc}
      />
    </div>
  );
}
