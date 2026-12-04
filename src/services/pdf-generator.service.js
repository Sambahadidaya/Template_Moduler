import sharp from 'sharp';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { getThemePalette } from '@core/theme/theme';
import { encodeCode128B } from '@/lib/barcode-code128';
import {
  generateCustomQr,
  generateSignedDocumentQr,
  renderStyledQrPngBuffer,
} from './qr-generator.service';
import { getQrDesignTemplateById } from '@modules/qrcode/services/qrcode.service';
import { attachPdfNetworkSandbox } from '@security/pdf-sandbox';
import { sanitizeSafeHtml } from '@security/sanitizer';
import { createSupabaseAdminClient } from '@/supabase/admin';

const MM_TO_PT = 2.83465;

function hexToPdfRgb(hexString, fallback = rgb(0.04, 0.04, 0.05)) {
  if (!hexString || typeof hexString !== 'string') return fallback;
  const cleaned = hexString.trim().replace(/^#/, '');
  if (!/^[0-9A-Fa-f]{6}$/.test(cleaned)) return fallback;
  const r = parseInt(cleaned.slice(0, 2), 16) / 255;
  const g = parseInt(cleaned.slice(2, 4), 16) / 255;
  const b = parseInt(cleaned.slice(4, 6), 16) / 255;
  return rgb(r, g, b);
}

async function resolveBackgroundPngBytes(template) {
  let rawImgBuffer = null;

  if (template?.bg_data_webp) {
    const b64 = String(template.bg_data_webp).replace(
      /^data:image\/[a-zA-Z0-9+.-]+;base64,/,
      ''
    );
    rawImgBuffer = Buffer.from(b64, 'base64');
  } else if (template?.bg_storage_path) {
    try {
      const supabaseAdmin = createSupabaseAdminClient();
      const { data: blob } = await supabaseAdmin.storage
        .from('template-backgrounds')
        .download(template.bg_storage_path);
      if (blob) {
        rawImgBuffer = Buffer.from(await blob.arrayBuffer());
      }
    } catch {
      rawImgBuffer = null;
    }
  }

  if (!rawImgBuffer || rawImgBuffer.byteLength === 0) return null;

  try {
    return await sharp(rawImgBuffer).png().toBuffer();
  } catch {
    return null;
  }
}

async function embedFontFamilyMatrix(pdfDoc) {
  const [
    helvReg,
    helvBold,
    helvItalic,
    helvBoldItalic,
    timesReg,
    timesBold,
    timesItalic,
    timesBoldItalic,
    courReg,
    courBold,
    courItalic,
    courBoldItalic,
  ] = await Promise.all([
    pdfDoc.embedFont(StandardFonts.Helvetica),
    pdfDoc.embedFont(StandardFonts.HelveticaBold),
    pdfDoc.embedFont(StandardFonts.HelveticaOblique),
    pdfDoc.embedFont(StandardFonts.HelveticaBoldOblique),
    pdfDoc.embedFont(StandardFonts.TimesRoman),
    pdfDoc.embedFont(StandardFonts.TimesRomanBold),
    pdfDoc.embedFont(StandardFonts.TimesRomanItalic),
    pdfDoc.embedFont(StandardFonts.TimesRomanBoldItalic),
    pdfDoc.embedFont(StandardFonts.Courier),
    pdfDoc.embedFont(StandardFonts.CourierBold),
    pdfDoc.embedFont(StandardFonts.CourierOblique),
    pdfDoc.embedFont(StandardFonts.CourierBoldOblique),
  ]);

  return {
    helvetica: {
      regular: helvReg,
      bold: helvBold,
      italic: helvItalic,
      boldItalic: helvBoldItalic,
    },
    times: {
      regular: timesReg,
      bold: timesBold,
      italic: timesItalic,
      boldItalic: timesBoldItalic,
    },
    courier: {
      regular: courReg,
      bold: courBold,
      italic: courItalic,
      boldItalic: courBoldItalic,
    },
  };
}

function pickPdfFont(fontMatrix, fontFamily = 'helvetica', bold = false, italic = false) {
  let mappedFamily = 'helvetica';
  if (fontFamily === 'times' || fontFamily === 'playfair' || fontFamily === 'merriweather') {
    mappedFamily = 'times';
  } else if (fontFamily === 'courier') {
    mappedFamily = 'courier';
  }
  const fam = fontMatrix[mappedFamily] || fontMatrix.helvetica;
  if (bold && italic) return fam.boldItalic;
  if (bold) return fam.bold;
  if (italic) return fam.italic;
  return fam.regular;
}

function resolvePlaceholders(templateStr = '', bindings = {}) {
  return String(templateStr || '').replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (_, key) => {
    const val = bindings?.[key];
    return val !== undefined && val !== null ? String(val) : '';
  });
}

/**
 * Generator PDF Kwitansi & Invoice berbasis pdf-lib yang merender:
 * - Warna latar kertas (bg_color)
 * - Gambar latar belakang dengan transparansi (bg_opacity) & overlay redup (bg_overlay_dim)
 * - Pilihan jenis font (Helvetica / Times / Courier) & style (bold, italic, underline, align)
 * - QR Code bertanda tangan HMAC-SHA256
 */
export async function generateCanvasDocumentPdf({
  template,
  bindings = {},
}) {
  const widthMm = Number(template?.paper_width_mm || 210);
  const heightMm = Number(template?.paper_height_mm || 148);
  const widthPt = widthMm * MM_TO_PT;
  const heightPt = heightMm * MM_TO_PT;

  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([widthPt, heightPt]);
  const fontMatrix = await embedFontFamilyMatrix(pdfDoc);

  // 1. Gambar warna latar halaman
  const bgRgb = hexToPdfRgb(template?.bg_color, rgb(1, 1, 1));
  page.drawRectangle({
    x: 0,
    y: 0,
    width: widthPt,
    height: heightPt,
    color: bgRgb,
  });

  // 2. Gambar background image beserta opacity & overlay redup apabila tersedia
  const bgOpacity = Math.max(0, Math.min(100, Number(template?.bg_opacity ?? 100))) / 100;
  const bgOverlayDim = Math.max(0, Math.min(85, Number(template?.bg_overlay_dim ?? 0))) / 100;

  const bgPngBytes = await resolveBackgroundPngBytes(template);
  if (bgPngBytes && bgOpacity > 0) {
    const embeddedBg = await pdfDoc.embedPng(bgPngBytes);
    const fitMode = template?.bg_fit || 'cover';

    if (fitMode === 'stretch') {
      page.drawImage(embeddedBg, {
        x: 0,
        y: 0,
        width: widthPt,
        height: heightPt,
        opacity: bgOpacity,
      });
    } else {
      const imgRatio = embeddedBg.width / embeddedBg.height;
      const pageRatio = widthPt / heightPt;
      let drawW = widthPt;
      let drawH = heightPt;

      if (
        (fitMode === 'cover' && imgRatio > pageRatio) ||
        (fitMode === 'contain' && imgRatio < pageRatio)
      ) {
        drawH = heightPt;
        drawW = heightPt * imgRatio;
      } else {
        drawW = widthPt;
        drawH = widthPt / imgRatio;
      }

      page.drawImage(embeddedBg, {
        x: (widthPt - drawW) / 2,
        y: (heightPt - drawH) / 2,
        width: drawW,
        height: drawH,
        opacity: bgOpacity,
      });
    }
  }

  if (bgOverlayDim > 0) {
    page.drawRectangle({
      x: 0,
      y: 0,
      width: widthPt,
      height: heightPt,
      color: rgb(0, 0, 0),
      opacity: bgOverlayDim,
    });
  }

  // 3. Bingkai tipis dokumen
  page.drawRectangle({
    x: 12,
    y: 12,
    width: widthPt - 24,
    height: heightPt - 24,
    borderColor: rgb(0.83, 0.83, 0.85),
    borderWidth: 0.75,
  });

  const qrResult = await generateSignedDocumentQr({
    documentNumber: bindings.document_number || 'DOC-PREVIEW',
    transactionNumber: bindings.transaction_number || 'TRX-PREVIEW',
    amount: bindings.amount_raw || '0.00',
    verifiedAt: bindings.verified_at || '',
  });
  const qrImage = await pdfDoc.embedPng(qrResult.pngBuffer);

  const defaultTextColor = hexToPdfRgb(template?.text_color, rgb(0.04, 0.04, 0.05));
  const mutedTextColor = rgb(0.42, 0.42, 0.46);
  const elements = Array.isArray(template?.layout_json) ? template.layout_json : [];

  for (const el of elements) {
    const baseXPt = Math.max(16, Math.min(widthPt - 24, Number(el.x || 20) * MM_TO_PT));
    const yFromTopPt = Number(el.y || 20) * MM_TO_PT;
    const fontSize = Math.max(8, Math.min(36, Number(el.fontSize || 11)));
    const yPt = Math.max(18, heightPt - yFromTopPt - fontSize);

    if (el.type === 'qr') {
      const qrSizePt = Math.max(36, Math.min(255, Number(el.sizeMm || 28) * MM_TO_PT));
      const qrMode = el.qrMode || 'hmac';
      let targetQrImage = qrImage;
      let qrContentText = qrResult.qrText;

      if (qrMode === 'custom') {
        qrContentText = el.qrContent || bindings.document_number || 'DOC';
      } else if (qrMode === 'dynamic') {
        const dynRaw = el.qrContent
          ? resolvePlaceholders(el.qrContent, bindings)
          : String(bindings[el.bindingKey || 'document_number'] ?? '');
        qrContentText = dynRaw || bindings.document_number || 'DOC';
      }

      const qrStyleTemplate = el.qrTemplateId
        ? await getQrDesignTemplateById(el.qrTemplateId)
        : null;

      if (qrStyleTemplate) {
        try {
          const styledQr = await renderStyledQrPngBuffer({
            content: qrContentText,
            designTemplate: qrStyleTemplate,
            bindings: {
              qr_name: bindings.document_number || bindings.payer_or_payee || 'Dokumen',
              qr_code_no: bindings.transaction_number || '1',
              created_date: bindings.verified_at || '',
            },
          });
          targetQrImage = await pdfDoc.embedPng(styledQr.pngBuffer);
        } catch {
          // Fallback ke QR standar bila gagal merasterisasi template kustom
          if (qrMode !== 'hmac') {
            const fallbackQr = await generateCustomQr(qrContentText);
            targetQrImage = await pdfDoc.embedPng(fallbackQr.pngBuffer);
          }
        }
      } else if (qrMode !== 'hmac') {
        const customQr = await generateCustomQr(qrContentText);
        targetQrImage = await pdfDoc.embedPng(customQr.pngBuffer);
      }

      page.drawImage(targetQrImage, {
        x: baseXPt,
        y: Math.max(14, heightPt - yFromTopPt - qrSizePt),
        width: qrSizePt,
        height: qrSizePt,
      });
      continue;
    }

    if (el.type === 'image') {
      if (el.imageDataUrl && String(el.imageDataUrl).startsWith('data:image/')) {
        try {
          const b64 = String(el.imageDataUrl).replace(
            /^data:image\/[a-zA-Z0-9+.-]+;base64,/,
            ''
          );
          const pngBuf = await sharp(Buffer.from(b64, 'base64')).png().toBuffer();
          const embeddedImg = await pdfDoc.embedPng(pngBuf);
          const imgWPt = Math.max(20, Math.min(widthPt - 20, Number(el.widthMm || 35) * MM_TO_PT));
          const imgHPt = Math.max(20, Math.min(heightPt - 20, Number(el.heightMm || 20) * MM_TO_PT));
          const imgOpacity = Math.max(0.1, Math.min(1, Number(el.opacity ?? 100) / 100));

          page.drawImage(embeddedImg, {
            x: baseXPt,
            y: Math.max(14, heightPt - yFromTopPt - imgHPt),
            width: imgWPt,
            height: imgHPt,
            opacity: imgOpacity,
          });
        } catch {
          // Abaikan elemen gambar rusak agar tidak menggagalkan seluruh dokumen
        }
      }
      continue;
    }

    if (el.type === 'barcode') {
      const bcWPt = Math.max(40, Math.min(widthPt - 28, Number(el.widthMm || 58) * MM_TO_PT));
      const bcHPt = Math.max(18, Math.min(120, Number(el.heightMm || 16) * MM_TO_PT));
      const bcMode = el.barcodeMode || 'binding';
      const bcText =
        bcMode === 'custom'
          ? resolvePlaceholders(el.barcodeContent || '', bindings)
          : String(bindings[el.bindingKey || 'document_number'] ?? 'DOC-0001');

      const encoded = encodeCode128B(bcText);
      const showVal = el.showValue !== false;
      const textAreaPt = showVal ? 10 : 0;
      const barsHeightPt = Math.max(10, bcHPt - textAreaPt);
      const moduleWPt = bcWPt / Math.max(1, encoded.totalModules);
      const bcColor = el.color ? hexToPdfRgb(el.color, defaultTextColor) : defaultTextColor;
      const bcBottomPt = Math.max(14, heightPt - yFromTopPt - bcHPt);

      for (const bar of encoded.bars) {
        page.drawRectangle({
          x: baseXPt + bar.x * moduleWPt,
          y: bcBottomPt + textAreaPt,
          width: Math.max(0.4, bar.w * moduleWPt),
          height: barsHeightPt,
          color: bcColor,
        });
      }

      if (showVal) {
        const monoFont = fontMatrix.courier.regular;
        const valFontSize = 7.5;
        const valW = monoFont.widthOfTextAtSize(encoded.text, valFontSize);
        const valX = baseXPt + Math.max(0, (bcWPt - valW) / 2);
        page.drawText(encoded.text, {
          x: valX,
          y: bcBottomPt + 1,
          size: valFontSize,
          font: monoFont,
          color: bcColor,
        });
      }
      continue;
    }

    const rawText = el.bindingKey
      ? String(bindings[el.bindingKey] ?? el.fallbackText ?? '-')
      : String(el.text ?? '');
    const slicedText = rawText.slice(0, 180);

    const textColor = el.color
      ? hexToPdfRgb(el.color, defaultTextColor)
      : el.muted
        ? mutedTextColor
        : defaultTextColor;

    const activeFont = pickPdfFont(
      fontMatrix,
      el.fontFamily || 'helvetica',
      Boolean(el.bold),
      Boolean(el.italic)
    );

    const textWidth = activeFont.widthOfTextAtSize(slicedText, fontSize);
    let drawX = baseXPt;
    if (el.align === 'center') {
      drawX = Math.max(14, baseXPt - textWidth / 2);
    } else if (el.align === 'right') {
      drawX = Math.max(14, baseXPt - textWidth);
    }

    page.drawText(slicedText, {
      x: drawX,
      y: yPt,
      size: fontSize,
      font: activeFont,
      color: textColor,
    });

    if (el.underline && textWidth > 0) {
      page.drawLine({
        start: { x: drawX, y: yPt - 1.8 },
        end: { x: drawX + textWidth, y: yPt - 1.8 },
        thickness: Math.max(0.65, fontSize * 0.06),
        color: textColor,
      });
    }
  }

  const pdfBytes = await pdfDoc.save();
  return {
    base64Pdf: Buffer.from(pdfBytes).toString('base64'),
    qrSignature: qrResult.signature,
  };
}

export async function generateTabularReportPdf({ title, htmlTable }) {
  const safeHtml = sanitizeSafeHtml(htmlTable);
  try {
    const chromium = (await import('@sparticuz/chromium-min')).default;
    const puppeteer = (await import('puppeteer-core')).default;
    const executablePath = await chromium.executablePath();

    const browser = await puppeteer.launch({
      args: chromium.args,
      defaultViewport: chromium.defaultViewport,
      executablePath,
      headless: true,
    });

    try {
      const lightPalette = getThemePalette('light');
      const page = await browser.newPage();
      await attachPdfNetworkSandbox(page);
      await page.setContent(
        `<!DOCTYPE html><html><head><meta charset="utf-8"/><style>body{font-family:sans-serif;font-size:12px;color:${lightPalette.textPrimary};padding:24px;}table{width:100%;border-collapse:collapse;}th,td{border:1px solid ${lightPalette.borderStrong};padding:6px 8px;text-align:left;}</style></head><body><h1>${sanitizeSafeHtml(
          title
        )}</h1>${safeHtml}</body></html>`,
        { waitUntil: 'domcontentloaded' }
      );
      const pdfBuffer = await page.pdf({ format: 'A4', printBackground: true });
      return Buffer.from(pdfBuffer).toString('base64');
    } finally {
      await browser.close();
    }
  } catch {
    const doc = await PDFDocument.create();
    const page = doc.addPage([595.28, 841.89]);
    const font = await doc.embedFont(StandardFonts.HelveticaBold);
    page.drawText(String(title || 'Laporan Keuangan').slice(0, 80), {
      x: 40,
      y: 790,
      size: 14,
      font,
      color: rgb(0.04, 0.04, 0.05),
    });
    const bytes = await doc.save();
    return Buffer.from(bytes).toString('base64');
  }
}
