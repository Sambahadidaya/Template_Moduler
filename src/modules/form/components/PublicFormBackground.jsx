'use client';

import { cn } from '@/lib/cn';

const HEX_REGEX = /^#[0-9A-Fa-f]{6}$/;

function sanitizeHexOrCssVar(candidate, fallbackCssVar = 'var(--color-canvas)') {
  const str = String(candidate || '').trim();
  return HEX_REGEX.test(str) ? str : fallbackCssVar;
}

function clampNum(val, min, max, fallback) {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function buildPatternStyle(patternType, sizePx, opacity) {
  const strokeColor = 'var(--color-text-muted)';
  const safeSize = clampNum(sizePx, 16, 64, 28);
  const safeOpacity = clampNum(opacity, 0.04, 0.45, 0.12);

  if (patternType === 'lines_horizontal') {
    return {
      opacity: safeOpacity,
      backgroundImage: `repeating-linear-gradient(0deg, ${strokeColor} 0px, ${strokeColor} 1px, transparent 1px, transparent ${safeSize}px)`,
    };
  }

  if (patternType === 'lines_diagonal') {
    return {
      opacity: safeOpacity,
      backgroundImage: `repeating-linear-gradient(45deg, ${strokeColor} 0px, ${strokeColor} 1px, transparent 1px, transparent ${safeSize}px)`,
    };
  }

  if (patternType === 'dots') {
    return {
      opacity: safeOpacity,
      backgroundImage: `radial-gradient(${strokeColor} 1.25px, transparent 1.25px)`,
      backgroundSize: `${safeSize}px ${safeSize}px`,
    };
  }

  // Default: grid (garis kotak-kotak)
  return {
    opacity: safeOpacity,
    backgroundImage: `linear-gradient(to right, ${strokeColor} 1px, transparent 1px), linear-gradient(to bottom, ${strokeColor} 1px, transparent 1px)`,
    backgroundSize: `${safeSize}px ${safeSize}px`,
  };
}

const BLOB_POSITIONS = [
  ' -top-20 -left-16 h-72 w-72 ',
  ' top-1/4 -right-20 h-80 w-80 ',
  ' -bottom-20 left-1/4 h-72 w-72 ',
  ' bottom-12 right-1/4 h-64 w-64 ',
];

/**
 * Merender kombinasi multi-layer latar belakang halaman formulir publik secara aman:
 * - Container menggunakan `relative isolate` sehingga membentuk stacking context mandiri
 * - Seluruh layer latar & dekorasi (BG Image, Overlay, Blob, Pattern) dikunci di `z-0` & `pointer-events-none`
 * - Seluruh konten formulir (`children`) berada di `relative z-10` sehingga tidak pernah tertutup latar.
 */
export function PublicFormBackground({
  themeConfig = {},
  bgImageUrl = null,
  isPreview = false,
  className = '',
  children,
}) {
  const cfg = themeConfig && typeof themeConfig === 'object' ? themeConfig : {};
  const baseMode = cfg.base_mode || 'default';
  const angle = clampNum(cfg.gradient_angle, 0, 360, 135);
  const bgImgOpacity = clampNum(cfg.bg_image_opacity, 0.05, 1, 0.45);
  const overlayOpacity = clampNum(cfg.bg_overlay_opacity, 0, 0.85, 0.25);

  let baseStyle = {};
  if (baseMode === 'solid') {
    baseStyle = {
      backgroundColor: sanitizeHexOrCssVar(cfg.solid_color || '#E4E4E7', 'var(--color-canvas)'),
    };
  } else if (baseMode === 'gradient') {
    const rawColors = Array.isArray(cfg.gradient_colors) ? cfg.gradient_colors : [];
    const c1 = sanitizeHexOrCssVar(rawColors[0], 'var(--color-surface-muted)');
    const c2 = sanitizeHexOrCssVar(rawColors[1], 'var(--color-canvas)');
    const c3 = rawColors[2] ? sanitizeHexOrCssVar(rawColors[2], '') : '';
    const stops = c3 ? `${c1}, ${c2}, ${c3}` : `${c1}, ${c2}`;
    baseStyle = {
      backgroundImage: `linear-gradient(${angle}deg, ${stops})`,
    };
  }

  const showBgImage = Boolean(bgImageUrl);
  const enableBlobs = Boolean(cfg.enable_blobs);
  const blobCount = clampNum(cfg.blob_count, 2, 4, 3);
  const blobOpacity = clampNum(cfg.blob_opacity, 0.05, 0.6, 0.18);
  const blobColors = Array.isArray(cfg.blob_colors) ? cfg.blob_colors : [];

  const enablePattern = Boolean(cfg.enable_pattern);
  const patternStyle = enablePattern
    ? buildPatternStyle(cfg.pattern_type || 'grid', cfg.pattern_size, cfg.pattern_opacity)
    : null;

  return (
    <div
      style={baseStyle}
      className={cn(
        'relative isolate bg-canvas text-text-primary transition-colors',
        isPreview
          ? 'overflow-hidden rounded-lg border border-border-subtle p-4'
          : 'min-h-screen w-full overflow-x-hidden',
        className
      )}
    >
      {/* Lapisan Dekoratif Terkunci di Belakang (z-0) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden select-none"
      >
        {showBgImage && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={bgImageUrl}
              alt=""
              style={{ opacity: bgImgOpacity }}
              className="absolute inset-0 h-full w-full object-cover"
            />
            {overlayOpacity > 0 && (
              <div
                style={{ opacity: overlayOpacity }}
                className="absolute inset-0 bg-canvas"
              />
            )}
          </>
        )}

        {enableBlobs &&
          BLOB_POSITIONS.slice(0, blobCount).map((posClass, idx) => {
            const customHex = blobColors[idx];
            const blobBg = HEX_REGEX.test(String(customHex || ''))
              ? customHex
              : idx % 2 === 0
                ? 'var(--color-accent)'
                : 'var(--color-text-muted)';
            return (
              <span
                key={idx}
                style={{
                  backgroundColor: blobBg,
                  opacity: blobOpacity,
                }}
                className={cn(
                  'absolute rounded-full blur-3xl',
                  isPreview ? 'scale-50' : '',
                  posClass
                )}
              />
            );
          })}

        {enablePattern && patternStyle && (
          <div style={patternStyle} className="absolute inset-0" />
        )}
      </div>

      {/* Konten Formulir Selalu Berada di Depan (z-10) */}
      <div className="relative z-10">{children}</div>
    </div>
  );
}
