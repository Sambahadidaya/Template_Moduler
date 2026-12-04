'use client';

import { useState } from 'react';
import { Modal } from '@ui/Modal';
import { Button } from '@ui/Button';
import { Select } from '@ui/Select';
import { Badge } from '@ui/Badge';
import { Icon } from '@ui/Icon';
import { formatDateShort, formatDateTimeWIB } from '@/lib/date';
import { StyledQrCanvas } from './StyledQrCanvas';
import { QrDownloadDropdown } from './QrDownloadDropdown';
import { DEFAULT_QR_DESIGN } from '../services/qr-renderer.service';

/**
 * Modal Pratinjau QR Code dari tabel riwayat:
 * merender QR real-time sesuai template desain yang dipilih (default aktif),
 * mendukung ganti template, salin isi QR, dan unduh PNG/SVG/JPEG/JPG.
 */
export function QrcodePreviewModal({
  open = false,
  qrcodeItem = null,
  templates = [],
  onClose,
  onNotify,
}) {
  const defaultTemplate =
    templates.find((t) => t.is_default) || templates[0] || DEFAULT_QR_DESIGN;

  const [selectedTemplateId, setSelectedTemplateId] = useState(
    defaultTemplate?.id || ''
  );

  if (!qrcodeItem) return null;

  const activeTemplate =
    templates.find((t) => t.id === selectedTemplateId) || defaultTemplate;

  const bindings = {
    qr_name: qrcodeItem.qr_name || '',
    qr_code_no: String(qrcodeItem.qr_code_no ?? ''),
    created_date: formatDateShort(qrcodeItem.created_at),
  };

  const handleCopyContent = async () => {
    try {
      await navigator.clipboard.writeText(qrcodeItem.qr_content || '');
      if (typeof onNotify === 'function') {
        onNotify('success', 'Disalin', 'Isi QR Code berhasil disalin ke papan klip.');
      }
    } catch {
      if (typeof onNotify === 'function') {
        onNotify('error', 'Gagal Menyalin', 'Browser tidak mengizinkan akses clipboard.');
      }
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Pratinjau QR #${qrcodeItem.qr_code_no} — ${qrcodeItem.qr_name}`}
      description="Dirender langsung di browser menggunakan template desain QR aktif (tanpa menyimpan file gambar di database)."
      maxWidthClass="max-w-xl"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={handleCopyContent}>
            <Icon name="Copy" size={14} />
            <span>Salin Isi QR</span>
          </Button>
          <div className="flex items-center gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={onClose}>
              Tutup
            </Button>
            <QrDownloadDropdown
              content={qrcodeItem.qr_content}
              design={activeTemplate}
              bindings={bindings}
              filenameBase={`qr-${qrcodeItem.qr_code_no}-${qrcodeItem.qr_name}`}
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
        </div>
      }
    >
      <div className="space-y-4">
        {templates.length > 1 && (
          <Select
            label="Pilih Template Gaya QR"
            value={activeTemplate?.id || ''}
            options={templates.map((tpl) => ({
              value: tpl.id || '',
              label: tpl.is_default ? `${tpl.name} (Default)` : tpl.name,
            }))}
            onChange={(e) => setSelectedTemplateId(e.target.value)}
          />
        )}

        <div className="flex flex-col items-center justify-center rounded-md border border-border-subtle bg-surface-muted p-6">
          <StyledQrCanvas
            content={qrcodeItem.qr_content}
            design={activeTemplate}
            bindings={bindings}
            maxSizePx={270}
            alt={`QR Code ${qrcodeItem.qr_name}`}
          />
        </div>

        <div className="grid grid-cols-1 gap-2 rounded-md border border-border-subtle bg-surface p-3 text-xs sm:grid-cols-2">
          <div>
            <p className="text-text-muted">No QR</p>
            <p className="font-mono font-semibold text-text-primary">{qrcodeItem.qr_code_no}</p>
          </div>
          <div>
            <p className="text-text-muted">Tanggal Buat</p>
            <p className="font-medium text-text-primary">
              {formatDateTimeWIB(qrcodeItem.created_at)}
            </p>
          </div>
          <div className="sm:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-text-muted">Isi QR</p>
              <Badge variant={qrcodeItem.content_type === 'url' ? 'info' : 'neutral'}>
                {qrcodeItem.content_type === 'url' ? 'Link / URL' : 'Teks'}
              </Badge>
            </div>
            <p className="mt-1 break-all rounded bg-surface-muted px-2.5 py-1.5 font-mono text-[11px] text-text-primary">
              {qrcodeItem.qr_content}
            </p>
          </div>
        </div>
      </div>
    </Modal>
  );
}
