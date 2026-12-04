'use client';

import { useEffect, useState } from 'react';
import { Modal } from '@ui/Modal';
import { Input } from '@ui/Input';
import { Select } from '@ui/Select';
import { Button } from '@ui/Button';
import { Icon } from '@ui/Icon';
import { formatDateShort } from '@/lib/date';
import { createQrcodeSchema } from '../schemas/qrcode.schema';
import { createQrcodeAction } from '../actions/qrcode.action';
import { DEFAULT_QR_DESIGN } from '../services/qr-renderer.service';
import { StyledQrCanvas } from './StyledQrCanvas';
import { QrDownloadDropdown } from './QrDownloadDropdown';

/**
 * Pop-up Form Pembuatan QR Code:
 * Input No (SMALLINT), Nama QR, dan Isi QR (link/teks bebas),
 * dilengkapi tombol Preview real-time & tombol Simpan (tanpa menyimpan gambar ke DB).
 */
export function QrcodeCreateModal({
  open = false,
  suggestedNextNo = 1,
  templates = [],
  onClose,
  onCreated,
  onNotify,
}) {
  const defaultTemplate =
    templates.find((t) => t.is_default) || templates[0] || DEFAULT_QR_DESIGN;

  const [qrCodeNo, setQrCodeNo] = useState(String(suggestedNextNo));
  const [qrName, setQrName] = useState('');
  const [qrContent, setQrContent] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState(defaultTemplate?.id || '');
  const [showPreview, setShowPreview] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setQrCodeNo(String(suggestedNextNo || 1));
      setQrName('');
      setQrContent('');
      setSelectedTemplateId(defaultTemplate?.id || '');
      setShowPreview(false);
      setFieldErrors({});
    }
  }, [open, suggestedNextNo, defaultTemplate?.id]);

  const activeTemplate =
    templates.find((t) => t.id === selectedTemplateId) || defaultTemplate;

  const validateClient = () => {
    const parsed = createQrcodeSchema.safeParse({
      qr_code_no: qrCodeNo,
      qr_name: qrName,
      qr_content: qrContent,
    });
    if (!parsed.success) {
      const nextErrors = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] || 'form');
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
      setFieldErrors(nextErrors);
      return null;
    }
    setFieldErrors({});
    return parsed.data;
  };

  const handleTogglePreview = () => {
    const valid = validateClient();
    if (!valid) return;
    setShowPreview(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const valid = validateClient();
    if (!valid) return;

    setSubmitting(true);
    try {
      const res = await createQrcodeAction(valid);
      if (!res?.ok) {
        if (typeof onNotify === 'function') {
          onNotify('error', 'Gagal Menyimpan', res?.error || 'Tidak dapat menyimpan QR Code.');
        }
        return;
      }
      if (typeof onCreated === 'function') {
        onCreated(res.qrcode);
      }
      if (typeof onClose === 'function') {
        onClose();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const previewBindings = {
    qr_name: qrName.trim() || 'Contoh Nama QR',
    qr_code_no: String(qrCodeNo || suggestedNextNo || 1),
    created_date: formatDateShort(new Date()),
  };

  return (
    <Modal
      open={open}
      onClose={submitting ? undefined : onClose}
      title="Buat QR Code Baru"
      description="Data teks QR disimpan ke database, sedangkan gambar QR dirender dinamis langsung dari website."
      maxWidthClass={showPreview ? 'max-w-3xl' : 'max-w-xl'}
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={submitting}
            onClick={handleTogglePreview}
          >
            <Icon name="Eye" size={14} />
            <span>{showPreview ? 'Perbarui Preview' : 'Preview QR'}</span>
          </Button>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={submitting}
              onClick={onClose}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="create-qrcode-form"
              size="sm"
              loading={submitting}
            >
              <Icon name="Save" size={14} />
              <span>Simpan QR Code</span>
            </Button>
          </div>
        </div>
      }
    >
      <div
        className={
          showPreview
            ? 'grid grid-cols-1 gap-5 md:grid-cols-12'
            : 'space-y-4'
        }
      >
        <form
          id="create-qrcode-form"
          onSubmit={handleSubmit}
          className={showPreview ? 'space-y-3.5 md:col-span-7' : 'space-y-3.5'}
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input
              label="No (Angka)"
              type="number"
              min={1}
              max={32767}
              required
              value={qrCodeNo}
              error={fieldErrors.qr_code_no}
              onChange={(e) => setQrCodeNo(e.target.value)}
            />
            <div className="sm:col-span-2">
              <Input
                label="Nama QR"
                placeholder="Contoh: Tautan Pendaftaran Event"
                required
                value={qrName}
                error={fieldErrors.qr_name}
                onChange={(e) => setQrName(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="qr-content-input"
              className="block text-xs font-medium text-text-secondary"
            >
              Isi QR (Link URL, Teks Bebas, atau Konten Lainnya)
            </label>
            <textarea
              id="qr-content-input"
              rows={4}
              required
              placeholder="https://domainanda.com/... atau teks bebas apa saja"
              value={qrContent}
              onChange={(e) => setQrContent(e.target.value)}
              className="w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
            />
            {fieldErrors.qr_content && (
              <p className="text-[11px] text-danger">{fieldErrors.qr_content}</p>
            )}
          </div>

          {templates.length > 1 && (
            <Select
              label="Template Gaya untuk Pratinjau"
              value={activeTemplate?.id || ''}
              options={templates.map((tpl) => ({
                value: tpl.id || '',
                label: tpl.is_default ? `${tpl.name} (Default)` : tpl.name,
              }))}
              onChange={(e) => setSelectedTemplateId(e.target.value)}
            />
          )}
        </form>

        {showPreview && (
          <div className="flex flex-col items-center justify-between gap-3 rounded-md border border-border-subtle bg-surface-muted p-4 md:col-span-5">
            <div className="text-center">
              <p className="text-xs font-semibold text-text-primary">Pratinjau Langsung</p>
              <p className="text-[11px] text-text-muted">
                Template: {activeTemplate?.name || 'Standar Korporat'}
              </p>
            </div>

            <StyledQrCanvas
              content={qrContent.trim() || 'https://example.com'}
              design={activeTemplate}
              bindings={previewBindings}
              maxSizePx={220}
              alt="Pratinjau QR Baru"
            />

            <QrDownloadDropdown
              content={qrContent.trim() || 'https://example.com'}
              design={activeTemplate}
              bindings={previewBindings}
              filenameBase={`qr-${qrCodeNo || 1}-${qrName || 'preview'}`}
              variant="secondary"
              size="sm"
              onDownloaded={(filename) => {
                if (typeof onNotify === 'function') {
                  onNotify('success', 'Berhasil Diunduh', `File ${filename} berhasil diunduh.`);
                }
              }}
              onError={(msg) => {
                if (typeof onNotify === 'function') {
                  onNotify('error', 'Gagal Mengunduh', msg);
                }
              }}
            />
          </div>
        )}
      </div>
    </Modal>
  );
}
