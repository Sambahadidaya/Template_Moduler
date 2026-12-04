'use client';

import { useMemo } from 'react';
import { buildStyledQrSvg } from '../services/qr-renderer.service';
import { cn } from '@/lib/cn';

/**
 * Komponen pratinjau QR Code real-time yang merender vektor SVG hasil buildStyledQrSvg
 * langsung di sisi browser (tanpa menyimpan gambar ke server/database).
 */
export function StyledQrCanvas({
  content = 'https://example.com',
  design = {},
  bindings = {},
  maxSizePx = 280,
  className = '',
  alt = 'Pratinjau QR Code',
}) {
  const rendered = useMemo(() => {
    try {
      const result = buildStyledQrSvg({
        content: content || 'https://example.com',
        design,
        bindings,
      });
      const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(result.svgString)}`;
      return { ok: true, ...result, dataUrl };
    } catch {
      return { ok: false, dataUrl: '', width: 240, height: 240 };
    }
  }, [content, design, bindings]);

  if (!rendered.ok) {
    return (
      <div
        className={cn(
          'flex items-center justify-center rounded-md border border-dashed border-border-strong bg-surface-muted p-6 text-xs text-text-muted',
          className
        )}
        style={{ width: maxSizePx, height: maxSizePx }}
      >
        Isi QR terlalu panjang atau tidak dapat dirender.
      </div>
    );
  }

  return (
    <div
      className={cn(
        'inline-flex items-center justify-center rounded-md',
        design?.bg_transparent &&
          'bg-[radial-gradient(var(--color-border-strong)_1px,transparent_1px)] [background-size:12px_12px] p-2',
        className
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={rendered.dataUrl}
        alt={alt}
        style={{
          maxWidth: `${maxSizePx}px`,
          maxHeight: `${Math.round(maxSizePx * 1.25)}px`,
          width: '100%',
          height: 'auto',
        }}
        className="block select-none object-contain"
      />
    </div>
  );
}
