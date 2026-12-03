'use client';

import { useEffect, useRef, useState } from 'react';
import ReactCrop from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';
import { themeTokens } from '@core/theme/theme';
import { Card } from '@ui/Card';
import { Button } from '@ui/Button';
import { Input } from '@ui/Input';
import { Select } from '@ui/Select';
import { Modal } from '@ui/Modal';
import { Icon } from '@ui/Icon';
import { Toast } from '@ui/Toast';
import {
  DEFAULT_RECEIPT_TEMPLATE,
  SAMPLE_PREVIEW_BINDINGS,
} from '../services/canvas-serializer';
import { useCanvasDragDrop } from '../hooks/useCanvasDragDrop';
import { ElementInspectorPanel } from './ElementInspectorPanel';
import {
  previewPrintTemplatePdfAction,
  savePrintTemplateAction,
} from '../actions/template-layout.action';

const PX_PER_MM = 2.8;

const CSS_FONT_MAP = {
  helvetica: 'ui-sans-serif, system-ui, -apple-system, Helvetica, Arial, sans-serif',
  times: '"Times New Roman", Times, Georgia, serif',
  courier: '"Courier New", Courier, ui-monospace, monospace',
};

function base64ToBlobUrl(base64Pdf) {
  if (!base64Pdf) return '';
  const byteChars = window.atob(base64Pdf);
  const byteArray = new Uint8Array(byteChars.length);
  for (let i = 0; i < byteChars.length; i += 1) {
    byteArray[i] = byteChars.charCodeAt(i);
  }
  const blob = new Blob([byteArray], { type: 'application/pdf' });
  return URL.createObjectURL(blob);
}

function renderTransformedCropToWebp(imageEl, crop, rotationDeg = 0, scalePercent = 100) {
  const scaleX = imageEl.naturalWidth / (imageEl.width || 1);
  const scaleY = imageEl.naturalHeight / (imageEl.height || 1);

  const srcX = crop?.width ? crop.x * scaleX : 0;
  const srcY = crop?.height ? crop.y * scaleY : 0;
  const srcW = crop?.width ? crop.width * scaleX : imageEl.naturalWidth;
  const srcH = crop?.height ? crop.height * scaleY : imageEl.naturalHeight;

  const maxOut = 1400;
  const downRatio = Math.min(1, maxOut / Math.max(srcW, srcH));
  const baseW = Math.max(60, Math.round(srcW * downRatio));
  const baseH = Math.max(60, Math.round(srcH * downRatio));

  const isSwapped = rotationDeg === 90 || rotationDeg === 270;
  const canvas = document.createElement('canvas');
  canvas.width = isSwapped ? baseH : baseW;
  canvas.height = isSwapped ? baseW : baseH;

  const ctx = canvas.getContext('2d');
  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((rotationDeg * Math.PI) / 180);
  const zoomFactor = Math.max(0.5, Math.min(3, Number(scalePercent || 100) / 100));
  ctx.scale(zoomFactor, zoomFactor);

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

  return canvas.toDataURL('image/webp', 0.85);
}

export function TemplateCanvasEditor({ initialTemplate = DEFAULT_RECEIPT_TEMPLATE }) {
  const [templateName, setTemplateName] = useState(initialTemplate.name);
  const [templateType, setTemplateType] = useState(initialTemplate.template_type);
  const [paperSize, setPaperSize] = useState({
    width: initialTemplate.paper_width_mm || 210,
    height: initialTemplate.paper_height_mm || 148,
  });
  const [colors, setColors] = useState({
    bgColor: initialTemplate.bg_color || themeTokens.light.surface,
    textColor: initialTemplate.text_color || themeTokens.light.textPrimary,
  });
  const [bgFit, setBgFit] = useState(initialTemplate.bg_fit || 'cover');
  const [bgOpacity, setBgOpacity] = useState(
    initialTemplate.bg_opacity !== undefined ? Number(initialTemplate.bg_opacity) : 100
  );
  const [bgOverlayDim, setBgOverlayDim] = useState(
    initialTemplate.bg_overlay_dim !== undefined ? Number(initialTemplate.bg_overlay_dim) : 0
  );
  const [bgPreviewUrl, setBgPreviewUrl] = useState(initialTemplate.bg_data_webp || '');
  const [bgRawBase64, setBgRawBase64] = useState(null);
  const [clearBgFlag, setClearBgFlag] = useState(false);

  // State Modal Editor Gambar (Crop + Rotate + Zoom)
  const [bgModalOpen, setBgModalOpen] = useState(false);
  const [sourceImgUrl, setSourceImgUrl] = useState('');
  const [crop, setCrop] = useState();
  const [rotation, setRotation] = useState(initialTemplate.bg_rotation || 0);
  const [zoomPercent, setZoomPercent] = useState(initialTemplate.bg_scale || 100);
  const [uploadError, setUploadError] = useState('');
  const imgRef = useRef(null);

  // State Modal Pratinjau Contoh (Layar + PDF)
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewTab, setPreviewTab] = useState('screen'); // 'screen' | 'pdf'
  const [previewPdfLoading, setPreviewPdfLoading] = useState(false);
  const [previewPdfUrl, setPreviewPdfUrl] = useState('');
  const [previewError, setPreviewError] = useState('');

  const [saving, setSaving] = useState(false);
  const [statusText, setStatusText] = useState('');
  const [toast, setToast] = useState({ open: false, type: 'success', title: '', message: '' });

  const {
    elements,
    selectedId,
    selectedElement,
    startDragging,
    onCanvasPointerMove,
    stopDragging,
    updateElementField,
    addElement,
    removeElement,
  } = useCanvasDragDrop({
    initialElements: initialTemplate.layout_json,
    paperWidthMm: paperSize.width,
    paperHeightMm: paperSize.height,
    pxPerMm: PX_PER_MM,
  });

  useEffect(() => {
    return () => {
      if (previewPdfUrl) {
        URL.revokeObjectURL(previewPdfUrl);
      }
    };
  }, [previewPdfUrl]);

  const buildCurrentPayload = () => ({
    id: initialTemplate.id,
    template_type: templateType,
    name: templateName,
    paper_width_mm: paperSize.width,
    paper_height_mm: paperSize.height,
    bg_color: colors.bgColor,
    text_color: colors.textColor,
    bg_fit: bgFit,
    bg_rotation: rotation,
    bg_scale: zoomPercent,
    bg_opacity: bgOpacity,
    bg_overlay_dim: bgOverlayDim,
    bg_storage_path: initialTemplate.bg_storage_path || null,
    bg_data_webp: bgPreviewUrl || null,
    bg_raw_base64: bgRawBase64,
    clear_background: clearBgFlag,
    is_default: true,
    layout_json: elements,
  });

  const handleSelectRawFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');
    if (file.size > 5 * 1024 * 1024) {
      setUploadError('Ukuran gambar maksimal 5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setSourceImgUrl(String(reader.result));
      setRotation(0);
      setZoomPercent(100);
      setCrop(undefined);
    };
    reader.readAsDataURL(file);
  };

  const rotateBy90 = (dir = 1) => {
    setRotation((prev) => (prev + dir * 90 + 360) % 360);
  };

  const applyEditedBackground = () => {
    if (!imgRef.current) return;
    const processedWebp = renderTransformedCropToWebp(
      imgRef.current,
      crop,
      rotation,
      zoomPercent
    );
    setBgPreviewUrl(processedWebp);
    setBgRawBase64(processedWebp);
    setClearBgFlag(false);
    setBgModalOpen(false);
  };

  const handleClearBackground = () => {
    setBgPreviewUrl('');
    setBgRawBase64(null);
    setClearBgFlag(true);
  };

  const handleAddText = () => {
    addElement({
      id: `txt_${Date.now()}`,
      type: 'text',
      label: 'Teks Baru',
      text: 'Keterangan Tambahan',
      x: 20,
      y: 32,
      fontSize: 11,
      fontFamily: 'helvetica',
      bold: false,
      italic: false,
      underline: false,
      align: 'left',
      muted: false,
    });
  };

  const handleAddBinding = () => {
    addElement({
      id: `bind_${Date.now()}`,
      type: 'binding',
      label: 'Field Dinamis',
      bindingKey: 'payment_method',
      x: 20,
      y: 90,
      fontSize: 10,
      fontFamily: 'helvetica',
      bold: false,
      italic: false,
      underline: false,
      align: 'left',
      muted: false,
    });
  };

  const handleOpenPreview = () => {
    setPreviewError('');
    setPreviewTab('screen');
    setPreviewOpen(true);
  };

  const handleLoadPdfPreview = async () => {
    setPreviewTab('pdf');
    setPreviewError('');
    setPreviewPdfLoading(true);
    try {
      const res = await previewPrintTemplatePdfAction(buildCurrentPayload());
      if (!res?.ok) {
        setPreviewError(res?.error || 'Gagal menyusun pratinjau PDF.');
        return;
      }
      if (previewPdfUrl) URL.revokeObjectURL(previewPdfUrl);
      const nextUrl = base64ToBlobUrl(res.base64Pdf);
      setPreviewPdfUrl(nextUrl);
    } finally {
      setPreviewPdfLoading(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setStatusText('');
    try {
      const res = await savePrintTemplateAction(buildCurrentPayload());
      setStatusText(
        res.ok
          ? 'Template (warna, transparansi latar, tipografi font & tata letak) berhasil disimpan.'
          : res.error
      );
      setToast({
        open: true,
        type: res.ok ? 'success' : 'error',
        title: res.ok ? 'Template Tersimpan' : 'Gagal Menyimpan Template',
        message: res.ok
          ? 'Perubahan desain siap digunakan pada pencetakan Kwitansi & Invoice.'
          : res.error,
      });
      if (res.ok) {
        setBgRawBase64(null);
      }
    } finally {
      setSaving(false);
    }
  };

  const bgFitCss =
    bgFit === 'stretch' ? '100% 100%' : bgFit === 'contain' ? 'contain' : 'cover';

  const renderElementStyle = (el) => {
    const resolvedTextColor = el.color || colors.textColor;
    const alignTransform =
      el.type !== 'qr' && el.align === 'center'
        ? 'translateX(-50%)'
        : el.type !== 'qr' && el.align === 'right'
          ? 'translateX(-100%)'
          : 'none';

    return {
      left: `${Math.round(el.x * PX_PER_MM)}px`,
      top: `${Math.round(el.y * PX_PER_MM)}px`,
      fontSize: `${el.fontSize || 11}px`,
      fontFamily: CSS_FONT_MAP[el.fontFamily || 'helvetica'],
      fontWeight: el.bold ? 700 : 400,
      fontStyle: el.italic ? 'italic' : 'normal',
      textDecoration: el.underline ? 'underline' : 'none',
      textAlign: el.align || 'left',
      transform: alignTransform,
      color: resolvedTextColor,
      whiteSpace: 'nowrap',
    };
  };

  return (
    <div className="space-y-4">
      <Card
        title="Kanvas Desainer Kwitansi & Invoice"
        subtitle="Atur jenis/style font, warna, transparansi/redup gambar background, serta pratinjau contoh"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={handleAddText}>
              <Icon name="Plus" size={13} />
              <span>Teks</span>
            </Button>
            <Button variant="secondary" size="sm" onClick={handleAddBinding}>
              <Icon name="Database" size={13} />
              <span>Field Data</span>
            </Button>
            <Button variant="secondary" size="sm" onClick={handleOpenPreview}>
              <Icon name="Eye" size={13} />
              <span>Pratinjau Contoh</span>
            </Button>
            <Button size="sm" loading={saving} onClick={handleSave}>
              <Icon name="Save" size={13} />
              <span>Simpan Template</span>
            </Button>
          </div>
        }
      >
        <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            label="Nama Template"
            value={templateName}
            onChange={(e) => setTemplateName(e.target.value)}
          />
          <Select
            label="Jenis Dokumen"
            value={templateType}
            options={[
              { value: 'kwitansi', label: 'Kwitansi Pembayaran (KWT)' },
              { value: 'invoice', label: 'Tagihan / Invoice (INV)' },
            ]}
            onChange={(e) => setTemplateType(e.target.value)}
          />
        </div>

        {statusText && (
          <p className="mb-3 rounded-md border border-border-strong bg-surface-muted px-3 py-2 text-xs font-medium text-text-primary">
            {statusText}
          </p>
        )}

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <div className="xl:col-span-8 overflow-auto rounded-md border border-border-strong bg-surface-muted p-5">
            <div
              onPointerMove={onCanvasPointerMove}
              onPointerUp={stopDragging}
              onPointerLeave={stopDragging}
              style={{
                width: `${Math.round(paperSize.width * PX_PER_MM)}px`,
                height: `${Math.round(paperSize.height * PX_PER_MM)}px`,
                backgroundColor: colors.bgColor,
              }}
              className="relative mx-auto rounded-xs border border-border-strong select-none overflow-hidden"
            >
              {/* Layer Gambar Background dengan Transparansi */}
              {bgPreviewUrl && (
                <div
                  aria-hidden="true"
                  style={{
                    backgroundImage: `url(${bgPreviewUrl})`,
                    backgroundSize: bgFitCss,
                    backgroundPosition: 'center',
                    backgroundRepeat: 'no-repeat',
                    opacity: bgOpacity / 100,
                  }}
                  className="pointer-events-none absolute inset-0"
                />
              )}

              {/* Layer Penutup / Redup (Overlay Dim) */}
              {bgOverlayDim > 0 && (
                <div
                  aria-hidden="true"
                  style={{ opacity: bgOverlayDim / 100 }}
                  className="pointer-events-none absolute inset-0 bg-text-primary"
                />
              )}

              {elements.map((el) => {
                const active = el.id === selectedId;
                return (
                  <div
                    key={el.id}
                    onPointerDown={(e) => startDragging(e, el.id)}
                    style={renderElementStyle(el)}
                    className={`absolute z-10 rounded px-1.5 py-0.5 cursor-move border transition-colors ${
                      active
                        ? 'border-accent bg-surface/80'
                        : 'border-transparent hover:border-border-strong'
                    }`}
                  >
                    {el.type === 'qr' ? (
                      <div
                        style={{
                          width: `${Math.round((el.sizeMm || 30) * PX_PER_MM)}px`,
                          height: `${Math.round((el.sizeMm || 30) * PX_PER_MM)}px`,
                        }}
                        className="flex flex-col items-center justify-center border border-border-strong bg-surface/90 text-[10px] text-text-primary"
                      >
                        <Icon name="QrCode" size={20} />
                        <span>QR HMAC</span>
                      </div>
                    ) : el.type === 'binding' ? (
                      <span className="font-mono">{`{{${el.bindingKey}}}`}</span>
                    ) : (
                      <span>{el.text}</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="xl:col-span-4">
            <ElementInspectorPanel
              selectedElement={selectedElement}
              onUpdateElement={updateElementField}
              onRemoveElement={removeElement}
              paperWidthMm={paperSize.width}
              paperHeightMm={paperSize.height}
              onPaperSizeChange={setPaperSize}
              bgColor={colors.bgColor}
              textColor={colors.textColor}
              bgFit={bgFit}
              bgOpacity={bgOpacity}
              bgOverlayDim={bgOverlayDim}
              hasBackgroundImage={Boolean(bgPreviewUrl)}
              onColorsChange={setColors}
              onBgFitChange={setBgFit}
              onBgOpacityChange={setBgOpacity}
              onBgOverlayDimChange={setBgOverlayDim}
              onOpenBackgroundModal={() => setBgModalOpen(true)}
              onClearBackground={handleClearBackground}
            />
          </div>
        </div>
      </Card>

      {/* Modal Pratinjau Contoh (Layar & PDF) */}
      <Modal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title={`Pratinjau Contoh: ${templateName}`}
        description="Simulasi hasil cetak Kwitansi/Invoice menggunakan data transaksi contoh"
        maxWidthClass="max-w-4xl"
        footer={
          <>
            {previewTab === 'pdf' && previewPdfUrl && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => window.open(previewPdfUrl, '_blank', 'noopener,noreferrer')}
              >
                <Icon name="ExternalLink" size={14} />
                <span>Buka PDF di Tab Baru</span>
              </Button>
            )}
            <Button size="sm" onClick={() => setPreviewOpen(false)}>
              Tutup Pratinjau
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-border-subtle pb-2.5">
            <div className="inline-flex rounded-md border border-border-strong bg-surface-muted p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setPreviewTab('screen')}
                className={`rounded px-3 py-1.5 font-medium transition-colors cursor-pointer ${
                  previewTab === 'screen'
                    ? 'bg-surface text-text-primary border border-border-subtle'
                    : 'text-text-muted hover:text-text-primary'
                }`}
              >
                Pratinjau Layar (Cepat)
              </button>
              <button
                type="button"
                onClick={handleLoadPdfPreview}
                className={`rounded px-3 py-1.5 font-medium transition-colors cursor-pointer ${
                  previewTab === 'pdf'
                    ? 'bg-surface text-text-primary border border-border-subtle'
                    : 'text-text-muted hover:text-text-primary'
                }`}
              >
                Pratinjau Dokumen PDF Asli
              </button>
            </div>
            <span className="text-[11px] text-text-muted">
              Ukuran: {paperSize.width} × {paperSize.height} mm
            </span>
          </div>

          {previewError && (
            <p className="rounded-md border border-danger bg-surface px-3 py-2 text-xs font-medium text-danger">
              {previewError}
            </p>
          )}

          {previewTab === 'screen' ? (
            <div className="overflow-auto rounded-md border border-border-strong bg-surface-muted p-5">
              <div
                style={{
                  width: `${Math.round(paperSize.width * PX_PER_MM)}px`,
                  height: `${Math.round(paperSize.height * PX_PER_MM)}px`,
                  backgroundColor: colors.bgColor,
                }}
                className="relative mx-auto rounded-xs border border-border-strong overflow-hidden shadow-sm"
              >
                {bgPreviewUrl && (
                  <div
                    aria-hidden="true"
                    style={{
                      backgroundImage: `url(${bgPreviewUrl})`,
                      backgroundSize: bgFitCss,
                      backgroundPosition: 'center',
                      backgroundRepeat: 'no-repeat',
                      opacity: bgOpacity / 100,
                    }}
                    className="pointer-events-none absolute inset-0"
                  />
                )}

                {bgOverlayDim > 0 && (
                  <div
                    aria-hidden="true"
                    style={{ opacity: bgOverlayDim / 100 }}
                    className="pointer-events-none absolute inset-0 bg-text-primary"
                  />
                )}

                {elements.map((el) => {
                  const sampleVal =
                    el.type === 'binding'
                      ? SAMPLE_PREVIEW_BINDINGS[el.bindingKey] || `Contoh ${el.bindingKey}`
                      : el.text;

                  return (
                    <div
                      key={el.id}
                      style={renderElementStyle(el)}
                      className="absolute z-10 px-1 py-0.5"
                    >
                      {el.type === 'qr' ? (
                        <div
                          style={{
                            width: `${Math.round((el.sizeMm || 30) * PX_PER_MM)}px`,
                            height: `${Math.round((el.sizeMm || 30) * PX_PER_MM)}px`,
                          }}
                          className="flex flex-col items-center justify-center border border-border-strong bg-surface p-1 text-[9px] text-text-primary"
                        >
                          <Icon name="QrCode" size={26} />
                          <span className="font-mono mt-0.5">VALID QR</span>
                        </div>
                      ) : (
                        <span>{sampleVal}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : previewPdfLoading ? (
            <div className="flex h-[420px] items-center justify-center rounded-md border border-dashed border-border-strong bg-surface-muted text-xs text-text-muted">
              Merender pratinjau PDF resmi beserta QR HMAC-SHA256...
            </div>
          ) : previewPdfUrl ? (
            <iframe
              title="Pratinjau Template PDF"
              src={previewPdfUrl}
              className="h-[460px] w-full rounded-lg border border-border-strong bg-surface"
            />
          ) : null}
        </div>
      </Modal>

      {/* Modal Unggah, Crop, Rotate & Zoom Gambar Background */}
      <Modal
        open={bgModalOpen}
        onClose={() => setBgModalOpen(false)}
        title="Unggah & Sesuaikan Gambar Latar Dokumen"
        description="Potong area gambar (crop), putar orientasi, atau perbesar sebelum disimpan ke basis data."
        maxWidthClass="max-w-2xl"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setBgModalOpen(false)}>
              Batal
            </Button>
            <Button
              size="sm"
              disabled={!sourceImgUrl}
              onClick={applyEditedBackground}
            >
              <Icon name="Check" size={14} />
              <span>Terapkan ke Kanvas</span>
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <label className="flex flex-col items-center justify-center gap-1.5 rounded-md border border-dashed border-border-strong bg-surface-muted p-4 text-center hover:border-accent transition-colors cursor-pointer">
            <Icon name="Upload" size={18} className="text-text-secondary" />
            <span className="text-xs font-medium text-text-primary">
              Pilih Gambar Background (JPG, PNG, atau WebP)
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleSelectRawFile}
              className="hidden"
            />
          </label>

          {uploadError && <p className="text-xs font-medium text-danger">{uploadError}</p>}

          {sourceImgUrl && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border-subtle bg-surface-muted px-3 py-2 text-xs">
                <div className="flex items-center gap-2">
                  <Button variant="secondary" size="sm" onClick={() => rotateBy90(-1)}>
                    <Icon name="RotateCcw" size={13} />
                    <span>Putar Kiri 90°</span>
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => rotateBy90(1)}>
                    <Icon name="RefreshCw" size={13} />
                    <span>Putar Kanan 90°</span>
                  </Button>
                  <span className="font-mono text-text-muted">{rotation}°</span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-text-secondary">Zoom:</span>
                  <input
                    type="range"
                    min={50}
                    max={250}
                    step={5}
                    value={zoomPercent}
                    onChange={(e) => setZoomPercent(Number(e.target.value))}
                    className="w-28 accent-accent cursor-pointer"
                  />
                  <span className="font-mono w-10 text-right">{zoomPercent}%</span>
                </div>
              </div>

              <div className="flex max-h-80 items-center justify-center overflow-auto rounded-md border border-border-subtle bg-surface p-3">
                <ReactCrop crop={crop} onChange={(c) => setCrop(c)}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    ref={imgRef}
                    src={sourceImgUrl}
                    alt="Editor gambar latar"
                    style={{
                      transform: `rotate(${rotation}deg) scale(${zoomPercent / 100})`,
                      transition: 'transform 120ms ease',
                    }}
                    className="max-h-72 object-contain"
                  />
                </ReactCrop>
              </div>
            </div>
          )}
        </div>
      </Modal>

      <Toast
        open={toast.open}
        type={toast.type}
        title={toast.title}
        message={toast.message}
        onClose={() => setToast((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}
