'use client';

import { useState } from 'react';
import ReactCrop from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';
import { Icon } from '@ui/Icon';

/**
 * Komponen Unggah Bukti Pembayaran dengan pratinjau pemotongan (react-image-crop)
 * dan kompresi sisi klien (< 2MB) sebelum divalidasi ulang oleh sharp di server.
 */
export function PaymentProofUploader({ onImageReady }) {
  const [previewUrl, setPreviewUrl] = useState('');
  const [crop, setCrop] = useState();
  const [fileError, setFileError] = useState('');

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileError('');

    if (file.size > 5 * 1024 * 1024) {
      setFileError('Ukuran gambar terlalu besar. Maksimal 5 MB sebelum dikompresi.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new window.Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxSide = 1280;
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          const ratio = Math.min(maxSide / width, maxSide / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        const compressedDataUrl = canvas.toDataURL('image/webp', 0.84);
        setPreviewUrl(compressedDataUrl);
        if (typeof onImageReady === 'function') {
          onImageReady(compressedDataUrl);
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-2.5">
      <label className="block text-xs font-semibold tracking-wide text-text-secondary">
        Bukti Transfer / Pembayaran (JPG, PNG, WebP)
      </label>

      <label className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border-strong bg-surface-muted p-5 text-center hover:border-accent transition-colors cursor-pointer">
        <Icon name="Upload" size={20} className="text-accent" />
        <span className="text-xs font-medium text-text-primary">
          Klik untuk memilih foto bukti pembayaran
        </span>
        <span className="text-[11px] text-text-muted">
          Otomatis dikonversi ke WebP aman & dibersihkan dari metadata EXIF
        </span>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleFileChange}
          className="hidden"
        />
      </label>

      {fileError && <p className="text-xs font-medium text-danger">{fileError}</p>}

      {previewUrl && (
        <div className="rounded-lg border border-border-subtle bg-surface p-3">
          <p className="mb-2 text-[11px] font-medium text-text-muted">
            Pratinjau Bukti Pembayaran:
          </p>
          <ReactCrop crop={crop} onChange={(c) => setCrop(c)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt="Pratinjau bukti pembayaran"
              className="max-h-60 rounded object-contain mx-auto"
            />
          </ReactCrop>
        </div>
      )}
    </div>
  );
}
