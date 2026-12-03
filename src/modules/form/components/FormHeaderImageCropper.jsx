'use client';

import { useRef, useState } from 'react';
import ReactCrop, {
  centerCrop,
  convertToPixelCrop,
  makeAspectCrop,
} from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';
import { Button } from '@ui/Button';
import { Icon } from '@ui/Icon';
import { Modal } from '@ui/Modal';

const BANNER_ASPECT = 4 / 1;

function createInitialBannerCrop(mediaWidth, mediaHeight) {
  return centerCrop(
    makeAspectCrop(
      {
        unit: '%',
        width: 96,
      },
      BANNER_ASPECT,
      mediaWidth,
      mediaHeight
    ),
    mediaWidth,
    mediaHeight
  );
}

/**
 * Komponen Upload & Crop Gambar Header Formulir (Rasio Banner 4:1 ala Google Forms).
 */
export function FormHeaderImageCropper({
  previewUrl = null,
  onCroppedBase64,
  onRemoveImage,
}) {
  const fileInputRef = useRef(null);
  const imgRef = useRef(null);
  const [rawImageSrc, setRawImageSrc] = useState('');
  const [cropModalOpen, setCropModalOpen] = useState(false);
  const [crop, setCrop] = useState();
  const [completedPixelCrop, setCompletedPixelCrop] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSelectFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setErrorMsg('Ukuran gambar maksimal 4 MB sebelum pemotongan.');
      e.target.value = '';
      return;
    }

    setErrorMsg('');
    setCompletedPixelCrop(null);
    const reader = new FileReader();
    reader.onload = () => {
      setRawImageSrc(String(reader.result || ''));
      setCropModalOpen(true);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleImageLoaded = (e) => {
    const { width, height } = e.currentTarget;
    const initialPercentCrop = createInitialBannerCrop(width, height);
    setCrop(initialPercentCrop);
    setCompletedPixelCrop(convertToPixelCrop(initialPercentCrop, width, height));
  };

  const handleApplyCrop = () => {
    const imageEl = imgRef.current;
    if (!imageEl) {
      setCropModalOpen(false);
      return;
    }

    const activePixelCrop =
      completedPixelCrop?.width && completedPixelCrop?.height
        ? completedPixelCrop
        : crop
          ? convertToPixelCrop(crop, imageEl.width, imageEl.height)
          : null;

    if (!activePixelCrop?.width || !activePixelCrop?.height) {
      if (rawImageSrc) {
        onCroppedBase64(rawImageSrc);
      }
      setCropModalOpen(false);
      return;
    }

    const scaleX = imageEl.naturalWidth / imageEl.width;
    const scaleY = imageEl.naturalHeight / imageEl.height;

    const targetWidth = Math.min(1280, Math.max(320, Math.round(activePixelCrop.width * scaleX)));
    const targetHeight = Math.max(80, Math.round(targetWidth / BANNER_ASPECT));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(
      imageEl,
      activePixelCrop.x * scaleX,
      activePixelCrop.y * scaleY,
      activePixelCrop.width * scaleX,
      activePixelCrop.height * scaleY,
      0,
      0,
      targetWidth,
      targetHeight
    );

    const croppedDataUrl = canvas.toDataURL('image/webp', 0.88);
    onCroppedBase64(croppedDataUrl);
    setCropModalOpen(false);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-text-primary">
            Gambar Header Formulir (Rasio Banner 4:1)
          </p>
          <p className="text-[11px] text-text-muted">
            Tampil paling atas formulir publik. Gambar akan disesuaikan rasionya terlebih dahulu.
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleSelectFile}
            className="hidden"
          />
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
          >
            <Icon name="ImagePlus" size={14} />
            <span>{previewUrl ? 'Ganti Gambar Header' : 'Upload Gambar Header'}</span>
          </Button>
          {previewUrl && (
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={onRemoveImage}
            >
              <Icon name="Trash2" size={13} />
              <span>Hapus</span>
            </Button>
          )}
        </div>
      </div>

      {errorMsg && <p className="text-xs font-medium text-danger">{errorMsg}</p>}

      {previewUrl && (
        <div className="overflow-hidden rounded-lg border border-border-subtle bg-surface-muted">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={previewUrl}
            alt="Pratinjau Header Formulir"
            className="aspect-[4/1] w-full object-cover"
          />
        </div>
      )}

      <Modal
        open={cropModalOpen}
        onClose={() => setCropModalOpen(false)}
        title="Sesuaikan Rasio Gambar Header (4:1)"
        description="Geser atau ubah ukuran kotak potong agar pas dengan bagian atas formulir."
        maxWidthClass="max-w-2xl"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setCropModalOpen(false)}>
              Batal
            </Button>
            <Button size="sm" onClick={handleApplyCrop}>
              <Icon name="Crop" size={14} />
              <span>Terapkan Potongan Header</span>
            </Button>
          </>
        }
      >
        <div className="flex max-h-[65vh] items-center justify-center overflow-auto rounded-lg border border-border-subtle bg-surface-muted p-3">
          {rawImageSrc && (
            <ReactCrop
              crop={crop}
              onChange={(_, percentCrop) => setCrop(percentCrop)}
              onComplete={(pixelCrop) => setCompletedPixelCrop(pixelCrop)}
              aspect={BANNER_ASPECT}
              ruleOfThirds
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                ref={imgRef}
                src={rawImageSrc}
                alt="Sumber Header"
                onLoad={handleImageLoaded}
                className="max-h-[56vh] w-auto object-contain"
              />
            </ReactCrop>
          )}
        </div>
      </Modal>
    </div>
  );
}
