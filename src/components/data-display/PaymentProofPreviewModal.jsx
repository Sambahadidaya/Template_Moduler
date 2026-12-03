'use client';

import { useEffect, useState } from 'react';
import { Modal } from '@ui/Modal';
import { Button } from '@ui/Button';
import { Icon } from '@ui/Icon';
import { getPaymentProofSignedUrlAction } from '@modules/form/actions/proof-viewer.action';

function dataUriToBlobUrl(dataUri) {
  const parts = String(dataUri || '').split(',');
  if (parts.length < 2) return null;
  const mimeMatch = parts[0].match(/data:([^;]+);base64/);
  const mimeType = mimeMatch ? mimeMatch[1] : 'image/webp';
  const binary = window.atob(parts[1]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType });
  return URL.createObjectURL(blob);
}

export function PaymentProofPreviewModal({
  open,
  onClose,
  storagePath = '',
  title = 'Bukti Transfer Pembayaran',
  subtitle = '',
  moduleId = 'finance',
  pagePath = '/finance/pending',
}) {
  const [imageDataUri, setImageDataUri] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    if (!open || !storagePath) {
      setImageDataUri('');
      setErrorMsg('');
      return undefined;
    }

    setLoading(true);
    setErrorMsg('');
    setImageDataUri('');

    getPaymentProofSignedUrlAction({
      storagePath,
      moduleId,
      pagePath,
    })
      .then((res) => {
        if (!active) return;
        if (!res?.ok) {
          setErrorMsg(res?.error || 'Tidak dapat memuat gambar bukti transfer.');
          return;
        }
        setImageDataUri(res.signedUrl);
      })
      .catch(() => {
        if (active) setErrorMsg('Gagal menghubungi penyimpanan bukti transfer.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [moduleId, open, pagePath, storagePath]);

  const handleOpenNewTab = () => {
    if (!imageDataUri) return;
    const blobUrl = dataUriToBlobUrl(imageDataUri);
    if (blobUrl) {
      window.open(blobUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const handleDownload = () => {
    if (!imageDataUri) return;
    const blobUrl = dataUriToBlobUrl(imageDataUri);
    const href = blobUrl || imageDataUri;
    const link = document.createElement('a');
    link.href = href;
    link.download = storagePath.split('/').pop() || 'bukti-transfer.webp';
    document.body.appendChild(link);
    link.click();
    link.remove();
    if (blobUrl) {
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={subtitle}
      maxWidthClass="max-w-xl"
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Tutup
          </Button>
          {imageDataUri && (
            <>
              <Button variant="secondary" size="sm" onClick={handleOpenNewTab}>
                <Icon name="ExternalLink" size={13} />
                <span>Buka Tab Baru</span>
              </Button>
              <Button size="sm" onClick={handleDownload}>
                <Icon name="Download" size={13} />
                <span>Unduh Bukti</span>
              </Button>
            </>
          )}
        </>
      }
    >
      <div className="flex min-h-[260px] flex-col items-center justify-center rounded-lg border border-border-subtle bg-surface-muted p-3">
        {loading && (
          <p className="text-xs text-text-muted">Memuat berkas bukti transfer terenkripsi...</p>
        )}

        {!loading && errorMsg && (
          <p className="text-xs font-medium text-danger">{errorMsg}</p>
        )}

        {!loading && imageDataUri && (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={imageDataUri}
            alt={title}
            className="max-h-[65vh] w-auto rounded-md border border-border-subtle bg-surface object-contain"
          />
        )}
      </div>
    </Modal>
  );
}
