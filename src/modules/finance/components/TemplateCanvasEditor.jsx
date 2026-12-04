'use client';

import { useEffect, useRef, useState } from 'react';
import ReactCrop from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';
import { themeTokens } from '@core/theme/theme';
import { encodeCode128B } from '@/lib/barcode-code128';
import { Card } from '@ui/Card';
import { Button } from '@ui/Button';
import { Input } from '@ui/Input';
import { Select } from '@ui/Select';
import { Modal } from '@ui/Modal';
import { Icon } from '@ui/Icon';
import { Toast } from '@ui/Toast';
import {
  CSS_FONT_MAP,
  DEFAULT_RECEIPT_TEMPLATE,
  SAMPLE_PREVIEW_BINDINGS,
  resolveTemplatePlaceholders,
} from '../services/canvas-serializer';
import { useCanvasDragDrop } from '../hooks/useCanvasDragDrop';
import { ElementInspectorPanel } from './ElementInspectorPanel';
import { StyledQrCanvas } from '@modules/qrcode/components/StyledQrCanvas';
import {
  previewPrintTemplatePdfAction,
  savePrintTemplateAction,
} from '../actions/template-layout.action';

const PX_PER_MM = 2.8;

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

function BarcodeSvgPreview({ value, widthPx, heightPx, color, showValue = true }) {
  const encoded = encodeCode128B(value);
  const textHeight = showValue ? 12 : 0;
  const barHeight = Math.max(12, heightPx - textHeight);

  return (
    <div
      style={{ width: `${widthPx}px`, height: `${heightPx}px`, color }}
      className="flex flex-col items-center justify-between overflow-hidden"
    >
      <svg
        width={widthPx}
        height={barHeight}
        viewBox={`0 0 ${Math.max(1, encoded.totalModules)} ${barHeight}`}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {encoded.bars.map((bar, idx) => (
          <rect
            key={idx}
            x={bar.x}
            y={0}
            width={bar.w}
            height={barHeight}
            fill="currentColor"
          />
        ))}
      </svg>
      {showValue && (
        <span className="font-mono text-[9px] leading-none tracking-wider truncate max-w-full">
          {encoded.text}
        </span>
      )}
    </div>
  );
}

function resolveQrBadgeLabel(el) {
  if (el.qrMode === 'custom') return 'QR LINK';
  if (el.qrMode === 'dynamic') return 'QR DINAMIS';
  return 'QR HMAC';
}

export function TemplateCanvasEditor({
  initialTemplate = DEFAULT_RECEIPT_TEMPLATE,
  qrDesignTemplates = [],
}) {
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

  // State Modal Editor Gambar Background (Crop + Rotate + Zoom)
  const [bgModalOpen, setBgModalOpen] = useState(false);
  const [sourceImgUrl, setSourceImgUrl] = useState('');
  const [crop, setCrop] = useState();
  const [rotation, setRotation] = useState(initialTemplate.bg_rotation || 0);
  const [zoomPercent, setZoomPercent] = useState(initialTemplate.bg_scale || 100);
  const [uploadError, setUploadError] = useState('');
  const imgRef = useRef(null);

  // State Modal Pratinjau Contoh (Layar + PDF)
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewTab, setPreviewTab] = useState('screen');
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
      label: 'Teks Statis',
      text: 'Keterangan Tambahan',
      x: 20,
      y: 32,
      fontSize: 11,
      fontFamily: 'poppins',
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
      label: 'Field Data Dinamis',
      bindingKey: 'payment_method',
      x: 20,
      y: 90,
      fontSize: 10,
      fontFamily: 'poppins',
      bold: false,
      italic: false,
      underline: false,
      align: 'left',
      muted: false,
    });
  };

  const handleAddImage = () => {
    addElement({
      id: `img_${Date.now()}`,
      type: 'image',
      label: 'Gambar / Logo',
      x: 155,
      y: 12,
      widthMm: 36,
      heightMm: 22,
      opacity: 100,
      imageDataUrl: null,
      fontSize: 10,
      fontFamily: 'poppins',
      bold: false,
      italic: false,
      underline: false,
      align: 'left',
      muted: false,
    });
  };

  const handleAddQr = () => {
    addElement({
      id: `qr_${Date.now()}`,
      type: 'qr',
      label: 'QR Code',
      x: 162,
      y: 92,
      sizeMm: 28,
      qrMode: 'dynamic',
      qrContent: 'https://verifikasi.contoh.id/{{document_number}}',
      fontSize: 10,
      fontFamily: 'poppins',
      bold: false,
      italic: false,
      underline: false,
      align: 'left',
      muted: false,
    });
  };

  const handleAddBarcode = () => {
    addElement({
      id: `bc_${Date.now()}`,
      type: 'barcode',
      label: 'Barcode Code128',
      x: 16,
      y: 124,
      widthMm: 62,
      heightMm: 16,
      barcodeMode: 'binding',
      bindingKey: 'document_number',
      barcodeContent: '',
      showValue: true,
      fontSize: 10,
      fontFamily: 'courier',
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
          ? 'Template desain Kwitansi & Invoice berhasil disimpan.'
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
    const isTextLike = el.type === 'text' || el.type === 'binding';
    const alignTransform =
      isTextLike && el.align === 'center'
        ? 'translateX(-50%)'
        : isTextLike && el.align === 'right'
          ? 'translateX(-100%)'
          : 'none';

    return {
      left: `${Math.round(el.x * PX_PER_MM)}px`,
      top: `${Math.round(el.y * PX_PER_MM)}px`,
      fontSize: `${el.fontSize || 11}px`,
      fontFamily: CSS_FONT_MAP[el.fontFamily || 'poppins'] || CSS_FONT_MAP.helvetica,
      fontWeight: el.bold ? 700 : 400,
      fontStyle: el.italic ? 'italic' : 'normal',
      textDecoration: el.underline ? 'underline' : 'none',
      textAlign: el.align || 'left',
      transform: alignTransform,
      color: resolvedTextColor,
      whiteSpace: 'nowrap',
    };
  };

  const renderElementContent = (el, isPreviewMode = false) => {
    if (el.type === 'qr') {
      const boxPx = Math.round((el.sizeMm || 30) * PX_PER_MM);
      const matchedQrTemplate = el.qrTemplateId
        ? qrDesignTemplates.find((tpl) => tpl.id === el.qrTemplateId)
        : null;

      if (matchedQrTemplate) {
        const previewContent =
          el.qrMode === 'custom'
            ? el.qrContent || SAMPLE_PREVIEW_BINDINGS.document_number
            : el.qrMode === 'dynamic'
              ? resolveTemplatePlaceholders(
                  el.qrContent || '{{document_number}}',
                  SAMPLE_PREVIEW_BINDINGS
                )
              : SAMPLE_PREVIEW_BINDINGS.document_number;

        return (
          <div
            style={{ width: `${boxPx}px`, height: `${boxPx}px` }}
            className="flex items-center justify-center overflow-hidden"
          >
            <StyledQrCanvas
              content={previewContent || 'KWT-CONTOH-000001'}
              design={matchedQrTemplate}
              bindings={{
                qr_name: SAMPLE_PREVIEW_BINDINGS.document_number,
                qr_code_no: '1',
                created_date: SAMPLE_PREVIEW_BINDINGS.verified_at,
              }}
              maxSizePx={boxPx}
              alt={`Pratinjau QR ${matchedQrTemplate.name}`}
            />
          </div>
        );
      }

      return (
        <div
          style={{ width: `${boxPx}px`, height: `${boxPx}px` }}
          className="flex flex-col items-center justify-center border border-border-strong bg-surface/95 p-1 text-[9px] text-text-primary text-center"
        >
          <Icon name="QrCode" size={Math.max(18, Math.min(34, Math.round(boxPx * 0.45)))} />
          <span className="font-mono mt-0.5 leading-tight">{resolveQrBadgeLabel(el)}</span>
        </div>
      );
    }

    if (el.type === 'image') {
      const wPx = Math.round((el.widthMm || 35) * PX_PER_MM);
      const hPx = Math.round((el.heightMm || 20) * PX_PER_MM);
      return (
        <div
          style={{
            width: `${wPx}px`,
            height: `${hPx}px`,
            opacity: (el.opacity ?? 100) / 100,
          }}
          className="flex items-center justify-center overflow-hidden"
        >
          {el.imageDataUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={el.imageDataUrl}
              alt={el.label || 'Gambar elemen'}
              className="h-full w-full object-contain pointer-events-none"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center border border-dashed border-border-strong bg-surface/90 text-[10px] text-text-muted">
              <Icon name="Image" size={16} />
              <span>Unggah Gambar</span>
            </div>
          )}
        </div>
      );
    }

    if (el.type === 'barcode') {
      const wPx = Math.round((el.widthMm || 58) * PX_PER_MM);
      const hPx = Math.round((el.heightMm || 16) * PX_PER_MM);
      const bcValue =
        (el.barcodeMode || 'binding') === 'custom'
          ? resolveTemplatePlaceholders(el.barcodeContent || 'DOC-0001', SAMPLE_PREVIEW_BINDINGS)
          : SAMPLE_PREVIEW_BINDINGS[el.bindingKey || 'document_number'] || 'KWT-CONTOH-000001';
      return (
        <BarcodeSvgPreview
          value={bcValue}
          widthPx={wPx}
          heightPx={hPx}
          color={el.color || colors.textColor}
          showValue={el.showValue !== false}
        />
      );
    }

    if (el.type === 'binding') {
      if (isPreviewMode) {
        return <span>{SAMPLE_PREVIEW_BINDINGS[el.bindingKey] || `Contoh ${el.bindingKey}`}</span>;
      }
      return <span className="font-mono">{`{{${el.bindingKey}}}`}</span>;
    }

    return <span>{el.text}</span>;
  };

  return (
    <div className="space-y-4">
      <Card
        title="Kanvas Desainer Kwitansi & Invoice"
        subtitle="Tambah teks statis, teks dinamis, gambar/logo, QR Code (HMAC/link/dinamis), atau Barcode Code128"
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            <Button variant="secondary" size="sm" onClick={handleAddText}>
              <Icon name="Type" size={13} />
              <span>Teks Statis</span>
            </Button>
            <Button variant="secondary" size="sm" onClick={handleAddBinding}>
              <Icon name="Database" size={13} />
              <span>Teks Dinamis</span>
            </Button>
            <Button variant="secondary" size="sm" onClick={handleAddImage}>
              <Icon name="ImagePlus" size={13} />
              <span>Gambar</span>
            </Button>
            <Button variant="secondary" size="sm" onClick={handleAddQr}>
              <Icon name="QrCode" size={13} />
              <span>QR Code</span>
            </Button>
            <Button variant="secondary" size="sm" onClick={handleAddBarcode}>
              <Icon name="Barcode" size={13} />
              <span>Barcode</span>
            </Button>
            <Button variant="secondary" size="sm" onClick={handleOpenPreview}>
              <Icon name="Eye" size={13} />
              <span>Pratinjau</span>
            </Button>
            <Button size="sm" loading={saving} onClick={handleSave}>
              <Icon name="Save" size={13} />
              <span>Simpan</span>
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
                const active = el.id === selectedId;
                return (
                  <div
                    key={el.id}
                    onPointerDown={(e) => startDragging(e, el.id)}
                    style={renderElementStyle(el)}
                    className={`absolute z-10 rounded px-1 py-0.5 cursor-move border transition-colors ${
                      active
                        ? 'border-accent bg-surface/75'
                        : 'border-transparent hover:border-border-strong'
                    }`}
                  >
                    {renderElementContent(el, false)}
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
              qrDesignTemplates={qrDesignTemplates}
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

                {elements.map((el) => (
                  <div
                    key={el.id}
                    style={renderElementStyle(el)}
                    className="absolute z-10 px-1 py-0.5"
                  >
                    {renderElementContent(el, true)}
                  </div>
                ))}
              </div>
            </div>
          ) : previewPdfLoading ? (
            <div className="flex h-[420px] items-center justify-center rounded-md border border-dashed border-border-strong bg-surface-muted text-xs text-text-muted">
              Merender pratinjau PDF resmi beserta gambar, QR Code & Barcode...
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
