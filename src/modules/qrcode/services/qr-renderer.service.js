import QRCode from 'qrcode';
import { themeTokens } from '@core/theme/theme';

export const QR_FONT_OPTIONS = [
  {
    value: 'poppins',
    label: 'Poppins (Modern Sans)',
    css: 'Poppins, ui-sans-serif, system-ui, sans-serif',
  },
  {
    value: 'lato',
    label: 'Lato (Humanist Sans)',
    css: 'Lato, ui-sans-serif, system-ui, sans-serif',
  },
  {
    value: 'roboto',
    label: 'Roboto (Neo-Grotesque)',
    css: 'Roboto, ui-sans-serif, system-ui, sans-serif',
  },
  {
    value: 'akzidenz',
    label: 'Akzidenz-Grotesk (Classic Grotesque)',
    css: 'Akzidenz-Grotesk, Helvetica Neue, Helvetica, Arial, sans-serif',
  },
  {
    value: 'montserrat',
    label: 'Montserrat (Geometric Display)',
    css: 'Montserrat, ui-sans-serif, system-ui, sans-serif',
  },
  {
    value: 'playfair',
    label: 'Playfair Display (Editorial Serif)',
    css: 'Playfair Display, Georgia, serif',
  },
  {
    value: 'merriweather',
    label: 'Merriweather (Classic Serif)',
    css: 'Merriweather, Georgia, serif',
  },
  {
    value: 'helvetica',
    label: 'Helvetica (Standard Sans)',
    css: 'Helvetica, Arial, ui-sans-serif, system-ui, sans-serif',
  },
  {
    value: 'times',
    label: 'Times New Roman (Standard Serif)',
    css: 'Times New Roman, Times, Georgia, serif',
  },
  {
    value: 'courier',
    label: 'Courier New (Monospace)',
    css: 'Courier New, Courier, ui-monospace, monospace',
  },
];

export const QR_CSS_FONT_MAP = Object.fromEntries(
  QR_FONT_OPTIONS.map((f) => [f.value, f.css])
);

export const QR_DYNAMIC_TOKENS = [
  { key: 'qr_name', label: 'Nama QR' },
  { key: 'qr_code_no', label: 'No QR' },
  { key: 'created_date', label: 'Tanggal Buat' },
];

export const DEFAULT_QR_DESIGN = {
  id: null,
  name: 'Standar Korporat',
  is_default: true,
  fg_color: themeTokens.light.textPrimary,
  eye_color: null,
  bg_color: themeTokens.light.surface,
  bg_transparent: false,
  dot_style: 'square',
  eye_style: 'square',
  error_correction: 'M',
  quiet_zone: 2,
  qr_size_px: 480,
  frame_shape: 'square',
  border_radius_px: 0,
  frame_padding_px: 16,
  frame_border_width: 0,
  frame_border_color: themeTokens.light.borderSubtle,
  use_logo: false,
  logo_data_webp: null,
  logo_size_percent: 22,
  logo_shape: 'rounded',
  logo_border_radius_px: 12,
  logo_bg_padding: true,
  show_text: false,
  text_mode: 'dynamic',
  static_text: '',
  dynamic_template: '{{qr_name}}',
  text_position: 'bottom',
  text_align: 'center',
  text_offset_x: 0,
  text_offset_y: 8,
  font_family: 'poppins',
  font_size: 16,
  font_bold: true,
  font_italic: false,
  font_underline: false,
  text_color: themeTokens.light.textPrimary,
  letter_spacing: 0,
};

export function detectQrContentType(rawContent = '') {
  const trimmed = String(rawContent || '').trim();
  if (/^https?:\/\/\S+/i.test(trimmed) || /^www\.\S+/i.test(trimmed)) {
    return 'url';
  }
  return 'text';
}

export function resolveQrTextTemplate(templateStr = '', bindings = {}) {
  return String(templateStr || '').replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (_, key) => {
    const val = bindings?.[key];
    return val !== undefined && val !== null ? String(val) : '';
  });
}

function escapeXml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function isFinderCell(row, col, count) {
  const topLeft = row < 7 && col < 7;
  const topRight = row < 7 && col >= count - 7;
  const bottomLeft = row >= count - 7 && col < 7;
  return topLeft || topRight || bottomLeft;
}

function resolveLogoRadius(logoShape, boxSize, customRadiusPx = 0) {
  const maxR = boxSize / 2;
  if (logoShape === 'circle') return maxR;
  if (logoShape === 'square') return 0;
  if (logoShape === 'custom') {
    return Math.max(0, Math.min(Number(customRadiusPx || 0), maxR));
  }
  return boxSize * 0.22;
}

function isPointInsideRoundedRect(px, py, rx, ry, width, height, radius) {
  if (px < rx || px > rx + width || py < ry || py > ry + height) {
    return false;
  }
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  if (r <= 0) return true;

  const left = rx + r;
  const right = rx + width - r;
  const top = ry + r;
  const bottom = ry + height - r;

  let cx = null;
  let cy = null;
  if (px < left && py < top) {
    cx = left;
    cy = top;
  } else if (px > right && py < top) {
    cx = right;
    cy = top;
  } else if (px < left && py > bottom) {
    cx = left;
    cy = bottom;
  } else if (px > right && py > bottom) {
    cx = right;
    cy = bottom;
  }

  if (cx === null || cy === null) return true;
  const dx = px - cx;
  const dy = py - cy;
  return dx * dx + dy * dy <= r * r;
}

function buildStarPoints(cx, cy, outerR, innerR) {
  const pts = [];
  for (let i = 0; i < 10; i += 1) {
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    pts.push(`${(cx + r * Math.cos(angle)).toFixed(2)},${(cy + r * Math.sin(angle)).toFixed(2)}`);
  }
  return pts.join(' ');
}

function renderDataModule(x, y, cellSize, dotStyle, fill) {
  const cx = x + cellSize / 2;
  const cy = y + cellSize / 2;

  switch (dotStyle) {
    case 'dots': {
      const r = (cellSize * 0.44).toFixed(2);
      return `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${r}" fill="${fill}" />`;
    }
    case 'rounded': {
      const pad = cellSize * 0.06;
      const s = cellSize - pad * 2;
      const rx = (s * 0.34).toFixed(2);
      return `<rect x="${(x + pad).toFixed(2)}" y="${(y + pad).toFixed(2)}" width="${s.toFixed(2)}" height="${s.toFixed(2)}" rx="${rx}" ry="${rx}" fill="${fill}" />`;
    }
    case 'star': {
      const outerR = cellSize * 0.52;
      const innerR = cellSize * 0.23;
      return `<polygon points="${buildStarPoints(cx, cy, outerR, innerR)}" fill="${fill}" />`;
    }
    case 'diamond': {
      const half = cellSize * 0.48;
      const pts = [
        `${cx.toFixed(2)},${(cy - half).toFixed(2)}`,
        `${(cx + half).toFixed(2)},${cy.toFixed(2)}`,
        `${cx.toFixed(2)},${(cy + half).toFixed(2)}`,
        `${(cx - half).toFixed(2)},${cy.toFixed(2)}`,
      ].join(' ');
      return `<polygon points="${pts}" fill="${fill}" />`;
    }
    case 'classy': {
      const pad = cellSize * 0.05;
      const x0 = x + pad;
      const y0 = y + pad;
      const s = cellSize - pad * 2;
      const r = s * 0.45;
      const d = `M ${(x0 + r).toFixed(2)} ${y0.toFixed(2)} L ${(x0 + s).toFixed(2)} ${y0.toFixed(2)} L ${(x0 + s).toFixed(2)} ${(y0 + s - r).toFixed(2)} Q ${(x0 + s).toFixed(2)} ${(y0 + s).toFixed(2)} ${(x0 + s - r).toFixed(2)} ${(y0 + s).toFixed(2)} L ${x0.toFixed(2)} ${(y0 + s).toFixed(2)} L ${x0.toFixed(2)} ${(y0 + r).toFixed(2)} Q ${x0.toFixed(2)} ${y0.toFixed(2)} ${(x0 + r).toFixed(2)} ${y0.toFixed(2)} Z`;
      return `<path d="${d}" fill="${fill}" />`;
    }
    case 'square':
    default: {
      const overlap = 0.2;
      return `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${(cellSize + overlap).toFixed(2)}" height="${(cellSize + overlap).toFixed(2)}" fill="${fill}" />`;
    }
  }
}

function renderFinderPattern(originX, originY, cellSize, eyeStyle, eyeColor, bgFill) {
  const outerSize = cellSize * 7;
  const midOffset = cellSize;
  const midSize = cellSize * 5;
  const innerOffset = cellSize * 2;
  const innerSize = cellSize * 3;

  if (eyeStyle === 'circle') {
    const cx = originX + outerSize / 2;
    const cy = originY + outerSize / 2;
    return [
      `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${(outerSize / 2).toFixed(2)}" fill="${eyeColor}" />`,
      `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${(midSize / 2).toFixed(2)}" fill="${bgFill}" />`,
      `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${(innerSize / 2).toFixed(2)}" fill="${eyeColor}" />`,
    ].join('');
  }

  const outerRx = eyeStyle === 'rounded' ? cellSize * 1.4 : 0;
  const midRx = eyeStyle === 'rounded' ? cellSize * 0.9 : 0;
  const innerRx = eyeStyle === 'rounded' ? cellSize * 0.65 : 0;

  return [
    `<rect x="${originX.toFixed(2)}" y="${originY.toFixed(2)}" width="${outerSize.toFixed(2)}" height="${outerSize.toFixed(2)}" rx="${outerRx.toFixed(2)}" ry="${outerRx.toFixed(2)}" fill="${eyeColor}" />`,
    `<rect x="${(originX + midOffset).toFixed(2)}" y="${(originY + midOffset).toFixed(2)}" width="${midSize.toFixed(2)}" height="${midSize.toFixed(2)}" rx="${midRx.toFixed(2)}" ry="${midRx.toFixed(2)}" fill="${bgFill}" />`,
    `<rect x="${(originX + innerOffset).toFixed(2)}" y="${(originY + innerOffset).toFixed(2)}" width="${innerSize.toFixed(2)}" height="${innerSize.toFixed(2)}" rx="${innerRx.toFixed(2)}" ry="${innerRx.toFixed(2)}" fill="${eyeColor}" />`,
  ].join('');
}

/**
 * Engine Isomorfik Renderer QR Code (SVG Vektor):
 * Bekerja di Browser (Live Preview + Export PNG/SVG/JPEG/JPG) dan di Server (Sharp -> PDF).
 */
export function buildStyledQrSvg({
  content = 'https://example.com',
  design = {},
  bindings = {},
} = {}) {
  const cfg = { ...DEFAULT_QR_DESIGN, ...(design || {}) };
  const safeContent = String(content || '').trim().slice(0, 2000) || 'https://example.com';

  // Jika menggunakan logo di tengah, naikkan minimal koreksi error ke Q atau H agar tetap mudah dipindai
  const requestedEcc = ['L', 'M', 'Q', 'H'].includes(cfg.error_correction)
    ? cfg.error_correction
    : 'M';
  const effectiveEcc =
    cfg.use_logo && cfg.logo_data_webp && (requestedEcc === 'L' || requestedEcc === 'M')
      ? 'H'
      : requestedEcc;

  const qr = QRCode.create(safeContent, {
    errorCorrectionLevel: effectiveEcc,
  });

  const moduleCount = qr.modules.size;
  const quietZone = Math.max(0, Math.min(8, Number(cfg.quiet_zone ?? 2)));
  const totalModules = moduleCount + quietZone * 2;

  const baseSize = Math.max(200, Math.min(1024, Number(cfg.qr_size_px || 480)));
  const framePadding = Math.max(0, Math.min(64, Number(cfg.frame_padding_px ?? 16)));
  const frameBorderW = Math.max(0, Math.min(12, Number(cfg.frame_border_width ?? 0)));

  // Hitung teks statis/dinamis bila aktif
  const resolvedText = cfg.show_text
    ? (
        cfg.text_mode === 'static'
          ? String(cfg.static_text || '')
          : resolveQrTextTemplate(cfg.dynamic_template || '{{qr_name}}', bindings)
      ).trim()
    : '';

  const fontSize = Math.max(8, Math.min(48, Number(cfg.font_size || 16)));
  const textOffsetX = Math.max(-120, Math.min(120, Number(cfg.text_offset_x || 0)));
  const textOffsetY = Math.max(-40, Math.min(60, Number(cfg.text_offset_y ?? 8)));
  const textBandHeight = resolvedText ? Math.round(fontSize * 1.65 + Math.abs(textOffsetY)) : 0;

  let canvasWidth = baseSize + framePadding * 2;
  let canvasHeight = baseSize + framePadding * 2 + textBandHeight;

  // Untuk bentuk wadah bulat sempurna, buat kanvas persegi
  if (cfg.frame_shape === 'circle') {
    const diameter = Math.max(canvasWidth, canvasHeight) + Math.round(baseSize * 0.14);
    canvasWidth = diameter;
    canvasHeight = diameter;
  }

  const qrDrawSize =
    cfg.frame_shape === 'circle'
      ? Math.round((canvasWidth - framePadding * 2 - textBandHeight) * 0.72)
      : baseSize;

  const qrOriginX = (canvasWidth - qrDrawSize) / 2;
  let qrOriginY = framePadding;
  if (cfg.frame_shape === 'circle') {
    const contentBlockH = qrDrawSize + textBandHeight;
    qrOriginY = (canvasHeight - contentBlockH) / 2 + (resolvedText && cfg.text_position === 'top' ? textBandHeight : 0);
  } else if (resolvedText && cfg.text_position === 'top') {
    qrOriginY = framePadding + textBandHeight;
  }

  const cellSize = qrDrawSize / totalModules;
  const matrixOriginX = qrOriginX + quietZone * cellSize;
  const matrixOriginY = qrOriginY + quietZone * cellSize;

  const fgColor = cfg.fg_color || themeTokens.light.textPrimary;
  const eyeColor = cfg.eye_color || fgColor;
  const bgColor = cfg.bg_color || themeTokens.light.surface;
  const finderInnerBg = cfg.bg_transparent ? themeTokens.light.surface : bgColor;

  let frameRx = 0;
  if (cfg.frame_shape === 'circle') {
    frameRx = canvasWidth / 2;
  } else if (cfg.frame_shape === 'custom') {
    frameRx = Math.min(Number(cfg.border_radius_px || 0), Math.min(canvasWidth, canvasHeight) / 2);
  }

  // Hitung area aman logo tengah
  const hasLogo = Boolean(cfg.use_logo && cfg.logo_data_webp);
  const logoPct = Math.max(10, Math.min(32, Number(cfg.logo_size_percent || 22))) / 100;
  const logoBoxSize = qrDrawSize * logoPct;
  const logoBoxX = qrOriginX + (qrDrawSize - logoBoxSize) / 2;
  const logoBoxY = qrOriginY + (qrDrawSize - logoBoxSize) / 2;
  const cutoutMargin = cfg.logo_bg_padding ? cellSize * 0.65 : cellSize * 0.25;
  const customLogoRadiusPx = Math.max(0, Math.min(100, Number(cfg.logo_border_radius_px ?? 12)));
  const logoRx = resolveLogoRadius(cfg.logo_shape, logoBoxSize, customLogoRadiusPx);
  const cutoutBoxSize = logoBoxSize + cutoutMargin * 2;
  const cutoutBoxX = logoBoxX - cutoutMargin;
  const cutoutBoxY = logoBoxY - cutoutMargin;
  const cutoutRx = resolveLogoRadius(
    cfg.logo_shape,
    cutoutBoxSize,
    customLogoRadiusPx > 0 ? customLogoRadiusPx + cutoutMargin : 0
  );

  const parts = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${canvasWidth}" height="${canvasHeight}" viewBox="0 0 ${canvasWidth} ${canvasHeight}">`
  );

  // Defs untuk clipPath frame & logo
  const clipDefs = [];
  clipDefs.push(
    `<clipPath id="qr-frame-clip"><rect x="0" y="0" width="${canvasWidth}" height="${canvasHeight}" rx="${frameRx.toFixed(2)}" ry="${frameRx.toFixed(2)}" /></clipPath>`
  );
  if (hasLogo) {
    clipDefs.push(
      `<clipPath id="qr-logo-clip"><rect x="${logoBoxX.toFixed(2)}" y="${logoBoxY.toFixed(2)}" width="${logoBoxSize.toFixed(2)}" height="${logoBoxSize.toFixed(2)}" rx="${logoRx.toFixed(2)}" ry="${logoRx.toFixed(2)}" /></clipPath>`
    );
  }
  parts.push(`<defs>${clipDefs.join('')}</defs>`);

  // Grup utama ter-clip oleh bentuk wadah
  parts.push('<g clip-path="url(#qr-frame-clip)">');

  // Latar belakang wadah
  if (!cfg.bg_transparent) {
    parts.push(
      `<rect x="0" y="0" width="${canvasWidth}" height="${canvasHeight}" rx="${frameRx.toFixed(2)}" ry="${frameRx.toFixed(2)}" fill="${bgColor}" />`
    );
  }

  // 3 Finder Patterns (Mata QR)
  parts.push(
    renderFinderPattern(matrixOriginX, matrixOriginY, cellSize, cfg.eye_style, eyeColor, finderInnerBg)
  );
  parts.push(
    renderFinderPattern(
      matrixOriginX + (moduleCount - 7) * cellSize,
      matrixOriginY,
      cellSize,
      cfg.eye_style,
      eyeColor,
      finderInnerBg
    )
  );
  parts.push(
    renderFinderPattern(
      matrixOriginX,
      matrixOriginY + (moduleCount - 7) * cellSize,
      cellSize,
      cfg.eye_style,
      eyeColor,
      finderInnerBg
    )
  );

  // Modul data QR
  for (let row = 0; row < moduleCount; row += 1) {
    for (let col = 0; col < moduleCount; col += 1) {
      if (isFinderCell(row, col, moduleCount)) continue;
      if (!qr.modules.get(row, col)) continue;

      const x = matrixOriginX + col * cellSize;
      const y = matrixOriginY + row * cellSize;

      // Lewati modul yang tertimpa area geometris logo tengah (mengikuti bentuk square/rounded/circle/custom)
      if (hasLogo) {
        const modCenterX = x + cellSize / 2;
        const modCenterY = y + cellSize / 2;
        if (
          isPointInsideRoundedRect(
            modCenterX,
            modCenterY,
            cutoutBoxX,
            cutoutBoxY,
            cutoutBoxSize,
            cutoutBoxSize,
            cutoutRx
          )
        ) {
          continue;
        }
      }

      parts.push(renderDataModule(x, y, cellSize, cfg.dot_style, fgColor));
    }
  }

  // Logo Tengah
  if (hasLogo) {
    if (cfg.logo_bg_padding) {
      const padBg = Math.max(3, Math.round(cellSize * 0.55));
      const bgSize = logoBoxSize + padBg * 2;
      const bgX = logoBoxX - padBg;
      const bgY = logoBoxY - padBg;
      const bgRx = resolveLogoRadius(
        cfg.logo_shape,
        bgSize,
        customLogoRadiusPx > 0 ? customLogoRadiusPx + padBg : 0
      );
      parts.push(
        `<rect x="${bgX.toFixed(2)}" y="${bgY.toFixed(2)}" width="${bgSize.toFixed(2)}" height="${bgSize.toFixed(2)}" rx="${bgRx.toFixed(2)}" ry="${bgRx.toFixed(2)}" fill="${finderInnerBg}" />`
      );
    }

    parts.push(
      `<image href="${escapeXml(cfg.logo_data_webp)}" x="${logoBoxX.toFixed(2)}" y="${logoBoxY.toFixed(2)}" width="${logoBoxSize.toFixed(2)}" height="${logoBoxSize.toFixed(2)}" preserveAspectRatio="xMidYMid meet" clip-path="url(#qr-logo-clip)" />`
    );
  }

  // Teks Statis / Dinamis
  if (resolvedText) {
    const fontFamilyCss = QR_CSS_FONT_MAP[cfg.font_family] || QR_CSS_FONT_MAP.poppins;
    const fontWeight = cfg.font_bold ? '700' : '400';
    const fontStyle = cfg.font_italic ? 'italic' : 'normal';
    const textDecoration = cfg.font_underline ? 'underline' : 'none';
    const textColor = cfg.text_color || themeTokens.light.textPrimary;
    const letterSpacing = Number(cfg.letter_spacing || 0);

    let textAnchor = 'middle';
    let baseTextX = canvasWidth / 2;
    if (cfg.text_align === 'left') {
      textAnchor = 'start';
      baseTextX = qrOriginX + quietZone * cellSize;
    } else if (cfg.text_align === 'right') {
      textAnchor = 'end';
      baseTextX = qrOriginX + qrDrawSize - quietZone * cellSize;
    }

    const finalX = baseTextX + textOffsetX;
    const finalY =
      cfg.text_position === 'top'
        ? qrOriginY - Math.max(6, textOffsetY) - Math.round(fontSize * 0.2)
        : qrOriginY + qrDrawSize + textOffsetY + Math.round(fontSize * 0.9);

    parts.push(
      `<text x="${finalX.toFixed(2)}" y="${finalY.toFixed(2)}" text-anchor="${textAnchor}" fill="${textColor}" font-family="${escapeXml(fontFamilyCss)}" font-size="${fontSize}" font-weight="${fontWeight}" font-style="${fontStyle}" text-decoration="${textDecoration}" letter-spacing="${letterSpacing}">${escapeXml(resolvedText)}</text>`
    );
  }

  parts.push('</g>');

  // Garis Tepi Frame (jika border width > 0)
  if (frameBorderW > 0) {
    const halfStroke = frameBorderW / 2;
    const strokeColor = cfg.frame_border_color || themeTokens.light.borderSubtle;
    parts.push(
      `<rect x="${halfStroke.toFixed(2)}" y="${halfStroke.toFixed(2)}" width="${(canvasWidth - frameBorderW).toFixed(2)}" height="${(canvasHeight - frameBorderW).toFixed(2)}" rx="${Math.max(0, frameRx - halfStroke).toFixed(2)}" ry="${Math.max(0, frameRx - halfStroke).toFixed(2)}" fill="none" stroke="${strokeColor}" stroke-width="${frameBorderW}" />`
    );
  }

  parts.push('</svg>');

  return {
    svgString: parts.join(''),
    width: canvasWidth,
    height: canvasHeight,
    resolvedText,
    effectiveEcc,
  };
}
