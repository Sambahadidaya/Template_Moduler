'use client';

import { useRef, useState } from 'react';
import ReactCrop, {
  centerCrop,
  convertToPixelCrop,
  makeAspectCrop,
} from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';
import { Modal } from '@ui/Modal';
import { Button } from '@ui/Button';
import { Icon } from '@ui/Icon';

function createInitialSquareCrop(mediaWidth, mediaHeight) {
  return centerCrop(
    makeAspectCrop(
      {
        unit: '%',
        width: 82,
      },
      1,
      mediaWidth,
      mediaHeight
    ),
    mediaWidth,
    mediaHeight
  );
}

/**
 * Modal Upload & Crop Logo Tengah QR Code berbasis react-image-crop.
 * Mendukung rasio 1:1 (direkomendasikan) atau bebas, serta rotasi 90 derajat.
 */
export function QrLogoCropperModal({
  open = false,
  rawImageSrc = '',
  onClose,
  onApplyCroppedBase64,
}) {
  const imgRef = useRef(null);
  const [crop, setCrop] = useState();
  const [completedPixelCrop, setCompletedPixelCrop] = useState(null);
  const [lockSquare, setLockSquare] = useState(true);
  const [rotationDeg, setRotationDeg] = useState(0);

  const handleImageLoaded = (e) => {
    const { width, height } = e.currentTarget;
    const initialCrop = createInitialSquareCrop(width, height);
    setCrop(initialCrop);
    setCompletedPixelCrop(convertToPixelCrop(initialCrop, width, height));
  };

  const handleRotate = () => {
    setRotationDeg((prev) => (prev + 90) % 360);
  };

  const handleApply = () => {
    const imageEl = imgRef.current;
    if (!imageEl || !rawImageSrc) {
      if (typeof onClose === 'function') onClose();
      return;
    }

    const activePixelCrop =
      completedPixelCrop?.width && completedPixelCrop?.height
        ? completedPixelCrop
        : crop
          ? convertToPixelCrop(crop, imageEl.width, imageEl.height)
          : null;

    const scaleX = imageEl.naturalWidth / (imageEl.width || 1);
    const scaleY = imageEl.naturalHeight / (imageEl.height || 1);

    const srcX = activePixelCrop?.width ? activePixelCrop.x * scaleX : 0;
    const srcY = activePixelCrop?.height ? activePixelCrop.y * scaleY : 0;
    const srcW = activePixelCrop?.width ? activePixelCrop.width * scaleX : imageEl.naturalWidth;
    const srcH = activePixelCrop?.height ? activePixelCrop.height * scaleY : imageEl.naturalHeight;

    const maxOut = 320;
    const downRatio = Math.min(1, maxOut / Math.max(srcW, srcH, 1));
    const baseW = Math.max(48, Math.round(srcW * downRatio));
    const baseH = Math.max(48, Math.round(srcH * downRatio));

    const isSwapped = rotationDeg === 90 || rotationDeg === 270;
    const canvas = document.createElement('canvas');
    canvas.width = isSwapped ? baseH : baseW;
    canvas.height = isSwapped ? baseW : baseH;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Pastikan kanvas benar-benar transparan (menjaga kanal alpha logo PNG)
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((rotationDeg * Math.PI) / 180);
    ctx.drawImage(
      imageEl,
      srcX,
      srcY,
      srcW,
      srcH,
      -baseW / 2,
      -baseH / 2,
      baseW,
      baseH
    );
    ctx.restore();

    // Ekspor PNG lossless agar transparansi alpha terjaga 100% di seluruh browser sebelum WebP hardening di server
    const croppedPng = canvas.toDataURL('image/png');
    if (typeof onApplyCroppedBase64 === 'function') {
      onApplyCroppedBase64(croppedPng);
    }
    setRotationDeg(0);
    if (typeof onClose === 'function') onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Potong & Sesuaikan Logo Tengah QR"
      description="Sesuaikan area crop logo agar proporsional di tengah QR Code (otomatis dikonversi ke WebP aman saat disimpan)."
      maxWidthClass="max-w-lg"
      footer={
        <>
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            Batal
          </Button>
          <Button type="button" size="sm" onClick={handleApply}>
            <Icon name="Crop" size={14} />
            <span>Terapkan Logo</span>
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border-subtle bg-surface-muted px-3 py-2 text-xs">
          <label className="inline-flex cursor-pointer items-center gap-2 text-text-secondary">
            <input
              type="checkbox"
              checked={lockSquare}
              onChange={(e) => setLockSquare(e.target.checked)}
              className="accent-accent"
            />
            <span>Kunci Rasio Persegi (1:1)</span>
          </label>
          <Button type="button" variant="secondary" size="sm" onClick={handleRotate}>
            <Icon name="RotateCcw" size={13} />
            <span>Putar 90° ({rotationDeg}°)</span>
          </Button>
        </div>

        <div className="flex max-h-[48vh] items-center justify-center overflow-auto rounded-md border border-border-subtle bg-surface-muted bg-[radial-gradient(var(--color-border-strong)_1px,transparent_1px)] [background-size:12px_12px] p-3">
          {rawImageSrc ? (
            <ReactCrop
              crop={crop}
              aspect={lockSquare ? 1 : undefined}
              onChange={(_, percentCrop) => setCrop(percentCrop)}
              onComplete={(pixelCrop) => setCompletedPixelCrop(pixelCrop)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                ref={imgRef}
                src={rawImageSrc}
                alt="Crop Logo QR"
                onLoad={handleImageLoaded}
                style={{
                  transform: `rotate(${rotationDeg}deg)`,
                  maxHeight: '42vh',
                  width: 'auto',
                }}
              />
            </ReactCrop>
          ) : (
            <p className="text-xs text-text-muted">Memuat gambar...</p>
          )}
        </div>
      </div>
    </Modal>
  );
}
