'use client';

import { useState } from 'react';
import { Modal } from './Modal';
import { Button } from './Button';
import { Icon } from './Icon';
import { Input } from './Input';

/**
 * Dialog Peringatan Penghapusan Permanen (Hard-Delete) yang menampilkan rincian
 * halaman & entitas lain yang ikut terhapus / terdampak secara berantai.
 */
export function ConfirmDeleteDialog({
  open = false,
  onClose,
  onConfirm,
  title = 'Konfirmasi Hapus Data Permanen',
  description = 'Tindakan ini tidak dapat dibatalkan dan akan tercatat di Audit Log.',
  entityLabel = '',
  impactItems = [],
  loadingImpact = false,
  submitting = false,
  requireTypedWord = '',
  confirmLabel = 'Ya, Hapus Permanen',
}) {
  const [typedText, setTypedText] = useState('');

  const handleClose = () => {
    setTypedText('');
    if (typeof onClose === 'function') onClose();
  };

  const handleConfirm = async () => {
    if (typeof onConfirm === 'function') {
      await onConfirm();
      setTypedText('');
    }
  };

  const isTypedBlocked =
    Boolean(requireTypedWord) &&
    typedText.trim().toUpperCase() !== requireTypedWord.trim().toUpperCase();

  return (
    <Modal
      open={open}
      onClose={submitting ? undefined : handleClose}
      title={title}
      description={description}
      maxWidthClass="max-w-lg"
      footer={
        <>
          <Button variant="secondary" size="sm" disabled={submitting} onClick={handleClose}>
            Batal
          </Button>
          <Button
            variant="danger"
            size="sm"
            loading={submitting}
            disabled={loadingImpact || isTypedBlocked}
            onClick={handleConfirm}
          >
            <Icon name="Trash2" size={13} />
            <span>{confirmLabel}</span>
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-xs">
        <div className="flex items-start gap-2.5 rounded-md border border-border-strong bg-surface-muted p-3">
          <Icon name="AlertTriangle" size={16} className="mt-0.5 shrink-0 text-danger" />
          <div className="space-y-1">
            <p className="font-semibold text-text-primary">
              Apakah Anda benar-benar yakin ingin menghapus{' '}
              {entityLabel ? <span className="font-mono text-danger">{entityLabel}</span> : 'data ini'}?
            </p>
            <p className="text-text-secondary">
              Data yang dihapus bersifat permanen, namun ringkasan jejak penghapusan akan disimpan ke Audit Log keamanan.
            </p>
          </div>
        </div>

        <div className="rounded-md border border-border-subtle bg-surface p-3 space-y-2">
          <p className="font-semibold text-text-primary">
            Data & Halaman yang Ikut Terhapus / Terdampak:
          </p>

          {loadingImpact ? (
            <p className="text-text-muted">Memeriksa keterkaitan data lintas modul...</p>
          ) : impactItems.length > 0 ? (
            <ul className="list-disc space-y-1 pl-4 text-text-secondary">
              {impactItems.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          ) : (
            <p className="text-text-muted">
              Tidak ada entitas turunan lintas modul yang terkait langsung.
            </p>
          )}
        </div>

        {requireTypedWord && (
          <Input
            label={`Ketik "${requireTypedWord}" untuk mengonfirmasi`}
            placeholder={requireTypedWord}
            value={typedText}
            onChange={(e) => setTypedText(e.target.value)}
          />
        )}
      </div>
    </Modal>
  );
}
