import ExcelJS from 'exceljs';
import { PDFDocument, PDFName, PDFString, StandardFonts, rgb } from 'pdf-lib';
import { formatDateTimeWIB } from '@/lib/date';
import { formatCurrencyIDR } from '@/lib/currency';

function tryParseNumericCell(val) {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (/^-?\d+(\.\d{1,2})?$/.test(trimmed)) {
    return Number(trimmed);
  }
  return null;
}

function formatPdfCellText(val, isNumeric = false) {
  if (val === null || val === undefined || val === '') return '';
  if (isNumeric) {
    const parsed = tryParseNumericCell(val);
    if (parsed !== null) {
      return formatCurrencyIDR(val);
    }
  }
  return String(val);
}

function normalizeSections({ columns = [], rows = [], footerRow = null, sections = null }) {
  if (Array.isArray(sections) && sections.length > 0) {
    return sections;
  }
  return [
    {
      title: '',
      subtitle: '',
      columns,
      rows,
      footerRow,
    },
  ];
}

function sanitizeWorksheetName(rawName, usedNames) {
  const base =
    String(rawName || 'Bagian')
      .replace(/[\\/*?:[\]]/g, '')
      .trim()
      .slice(0, 27) || 'Bagian';
  let candidate = base;
  let counter = 2;
  while (usedNames.has(candidate.toLowerCase())) {
    candidate = `${base.slice(0, 24)} (${counter})`;
    counter += 1;
  }
  usedNames.add(candidate.toLowerCase());
  return candidate;
}

function extractAttachmentLabelFromRow(row) {
  const refCode =
    row.submission_number ||
    row.transaction_number ||
    row.receipt_number ||
    row.entry_number ||
    '';
  const party = row.respondent_name || row.payer_or_payee || row.description || '';
  if (refCode && party) return `${refCode} — ${party}`;
  return refCode || party || 'Lampiran Bukti Pembayaran';
}

function addPdfClickableLinkAnnotation(pdfDoc, page, url, x, y, width, height) {
  try {
    const linkAnnotation = pdfDoc.context.obj({
      Type: 'Annot',
      Subtype: 'Link',
      Rect: [x, y, x + width, y + height],
      Border: [0, 0, 0],
      A: {
        Type: 'Action',
        S: 'URI',
        URI: PDFString.of(url),
      },
    });
    const linkRef = pdfDoc.context.register(linkAnnotation);
    const annotsKey = PDFName.of('Annots');
    const existingAnnots = page.node.lookup(annotsKey);
    if (existingAnnots && typeof existingAnnots.push === 'function') {
      existingAnnots.push(linkRef);
    } else {
      page.node.set(annotsKey, pdfDoc.context.obj([linkRef]));
    }
  } catch {
    // Abaikan anotasi interaktif bila viewer tidak mendukung; teks URL tetap tercetak
  }
}

function writeSectionToSheet(sheet, sec, startRowIndex, collectedExcelAttachments) {
  const columns = sec.columns || [];
  const rows = sec.rows || [];
  const footerRow = sec.footerRow || null;
  const colCount = Math.max(1, columns.length);
  let rowIdx = startRowIndex;

  if (sec.title) {
    sheet.mergeCells(rowIdx, 1, rowIdx, colCount);
    const secTitleCell = sheet.getCell(rowIdx, 1);
    secTitleCell.value = sec.subtitle ? `${sec.title} (${sec.subtitle})` : sec.title;
    secTitleCell.font = { bold: true, size: 11, color: { argb: 'FF09090B' } };
    secTitleCell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE4E4E7' },
    };
    sheet.getRow(rowIdx).height = 20;
    rowIdx += 1;
  }

  const headerRow = sheet.getRow(rowIdx);
  columns.forEach((col, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = col.header;
    cell.font = { bold: true, size: 10, color: { argb: 'FF09090B' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFF4F4F5' },
    };
    cell.alignment = {
      horizontal: col.align === 'right' ? 'right' : col.align === 'center' ? 'center' : 'left',
      vertical: 'middle',
    };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFD4D4D8' } },
      bottom: { style: 'thin', color: { argb: 'FFD4D4D8' } },
    };
  });
  headerRow.height = 22;
  rowIdx += 1;

  if (rows.length === 0) {
    sheet.mergeCells(rowIdx, 1, rowIdx, colCount);
    const emptyCell = sheet.getCell(rowIdx, 1);
    emptyCell.value = 'Belum ada data tercatat pada bagian ini.';
    emptyCell.font = { italic: true, size: 9.5, color: { argb: 'FF71717A' } };
    rowIdx += 1;
  } else {
    for (const row of rows) {
      const excelRow = sheet.getRow(rowIdx);
      const attachmentUrl = row._resolved_attachment_url || null;

      if (attachmentUrl && Array.isArray(collectedExcelAttachments)) {
        collectedExcelAttachments.push({
          refLabel: extractAttachmentLabelFromRow(row),
          url: attachmentUrl,
        });
      }

      columns.forEach((col, idx) => {
        const cell = excelRow.getCell(idx + 1);

        if (col.isAttachmentLink) {
          if (attachmentUrl) {
            cell.value = {
              text: 'Lihat Bukti Transfer',
              hyperlink: attachmentUrl,
            };
            cell.font = {
              size: 10,
              color: { argb: 'FF1D4ED8' },
              underline: true,
            };
          } else {
            cell.value = '-';
            cell.font = { size: 10, color: { argb: 'FF71717A' } };
          }
          cell.alignment = {
            horizontal: col.align === 'right' ? 'right' : col.align === 'center' ? 'center' : 'left',
            vertical: 'middle',
          };
          cell.border = {
            bottom: { style: 'thin', color: { argb: 'FFE4E4E7' } },
          };
          return;
        }

        const rawVal = row[col.key] ?? '';
        const parsedNum = col.isNumeric ? tryParseNumericCell(rawVal) : null;

        if (parsedNum !== null) {
          cell.value = parsedNum;
          cell.numFmt = '#,##0.00';
        } else {
          cell.value = String(rawVal);
        }

        cell.font = { size: 10, color: { argb: 'FF18181B' } };
        cell.alignment = {
          horizontal: col.align === 'right' ? 'right' : col.align === 'center' ? 'center' : 'left',
          vertical: 'middle',
        };
        cell.border = {
          bottom: { style: 'thin', color: { argb: 'FFE4E4E7' } },
        };
      });
      rowIdx += 1;
    }
  }

  if (footerRow) {
    const totalRow = sheet.getRow(rowIdx);
    columns.forEach((col, idx) => {
      const cell = totalRow.getCell(idx + 1);
      const rawVal = footerRow[col.key] ?? '';
      const parsedNum = col.isNumeric ? tryParseNumericCell(rawVal) : null;

      if (parsedNum !== null) {
        cell.value = parsedNum;
        cell.numFmt = '#,##0.00';
      } else {
        cell.value = String(rawVal);
      }

      cell.font = { bold: true, size: 10, color: { argb: 'FF09090B' } };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFF4F4F5' },
      };
      cell.alignment = {
        horizontal: col.align === 'right' ? 'right' : col.align === 'center' ? 'center' : 'left',
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FF3F3F46' } },
        bottom: { style: 'double', color: { argb: 'FF09090B' } },
      };
    });
    rowIdx += 1;
  }

  return rowIdx;
}

/**
 * Menghasilkan file Excel (.xlsx) mendukung baik tabel tunggal, multi-tabel,
 * maupun kolom & sheet Lampiran Tautan Bukti Pembayaran.
 */
export async function generateExcelBuffer({
  title = 'Laporan Data',
  subtitle = '',
  columns = [],
  rows = [],
  footerRow = null,
  sections = null,
  excelSheetMode = 'stacked',
}) {
  const normalized = normalizeSections({ columns, rows, footerRow, sections });
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'WebModuler1';
  workbook.created = new Date();

  const usedSheetNames = new Set();
  const collectedAttachments = [];

  if (excelSheetMode === 'sheets' && normalized.length > 1) {
    for (const sec of normalized) {
      const sheetName = sanitizeWorksheetName(sec.title || title, usedSheetNames);
      const sheet = workbook.addWorksheet(sheetName, {
        views: [{ state: 'frozen', ySplit: 4 }],
      });
      const colCount = Math.max(1, (sec.columns || []).length);

      sheet.mergeCells(1, 1, 1, colCount);
      const titleCell = sheet.getCell(1, 1);
      titleCell.value = sec.title ? `${title} — ${sec.title}` : title;
      titleCell.font = { bold: true, size: 13, color: { argb: 'FF09090B' } };

      sheet.mergeCells(2, 1, 2, colCount);
      const subCell = sheet.getCell(2, 1);
      const activeSub = sec.subtitle || subtitle;
      subCell.value = `${activeSub ? `${activeSub} · ` : ''}Dicetak: ${formatDateTimeWIB(new Date())}`;
      subCell.font = { size: 9, color: { argb: 'FF71717A' } };

      writeSectionToSheet(sheet, { ...sec, title: '' }, 4, collectedAttachments);

      (sec.columns || []).forEach((col, idx) => {
        let maxLen = String(col.header || '').length + 4;
        if (col.isAttachmentLink) maxLen = Math.max(maxLen, 22);
        for (const r of (sec.rows || []).slice(0, 100)) {
          const len = String(r[col.key] ?? '').length + 3;
          if (len > maxLen) maxLen = len;
        }
        sheet.getColumn(idx + 1).width = Math.max(12, Math.min(42, maxLen));
      });
    }
  } else {
    const sheetName = sanitizeWorksheetName(title, usedSheetNames);
    const isSinglePlain = normalized.length === 1 && !normalized[0].title;
    const sheet = workbook.addWorksheet(
      sheetName,
      isSinglePlain ? { views: [{ state: 'frozen', ySplit: 4 }] } : {}
    );

    const maxColCount = Math.max(
      1,
      ...normalized.map((s) => (s.columns || []).length)
    );

    sheet.mergeCells(1, 1, 1, maxColCount);
    const titleCell = sheet.getCell(1, 1);
    titleCell.value = title;
    titleCell.font = { bold: true, size: 13, color: { argb: 'FF09090B' } };

    sheet.mergeCells(2, 1, 2, maxColCount);
    const subCell = sheet.getCell(2, 1);
    subCell.value = `${subtitle ? `${subtitle} · ` : ''}Dicetak: ${formatDateTimeWIB(new Date())}`;
    subCell.font = { size: 9, color: { argb: 'FF71717A' } };

    let cursorRow = 4;
    const widthMaxByCol = new Map();

    for (const sec of normalized) {
      cursorRow = writeSectionToSheet(sheet, sec, cursorRow, collectedAttachments);
      cursorRow += 1;

      (sec.columns || []).forEach((col, idx) => {
        let maxLen = String(col.header || '').length + 4;
        if (col.isAttachmentLink) maxLen = Math.max(maxLen, 22);
        for (const r of (sec.rows || []).slice(0, 100)) {
          const len = String(r[col.key] ?? '').length + 4;
          if (len > maxLen) maxLen = len;
        }
        const prev = widthMaxByCol.get(idx + 1) || 12;
        if (maxLen > prev) widthMaxByCol.set(idx + 1, maxLen);
      });
    }

    for (const [colIdx, maxLen] of widthMaxByCol.entries()) {
      sheet.getColumn(colIdx).width = Math.max(12, Math.min(44, maxLen));
    }
  }

  // Tambahkan Sheet Daftar Lampiran Bukti jika terdapat lampiran terkait
  const dedupedAttachments = [];
  const seenUrls = new Set();
  for (const att of collectedAttachments) {
    if (!seenUrls.has(att.url)) {
      seenUrls.add(att.url);
      dedupedAttachments.push(att);
    }
  }

  if (dedupedAttachments.length > 0) {
    const attSheetName = sanitizeWorksheetName('Lampiran Bukti', usedSheetNames);
    const attSheet = workbook.addWorksheet(attSheetName, {
      views: [{ state: 'frozen', ySplit: 3 }],
    });
    attSheet.mergeCells(1, 1, 1, 3);
    const hCell = attSheet.getCell(1, 1);
    hCell.value = `Daftar Lampiran Bukti Pembayaran — ${title}`;
    hCell.font = { bold: true, size: 12, color: { argb: 'FF09090B' } };

    const tblHead = attSheet.getRow(3);
    ['No.', 'Referensi Transaksi / Responden', 'Tautan Lampiran Bukti'].forEach((label, i) => {
      const c = tblHead.getCell(i + 1);
      c.value = label;
      c.font = { bold: true, size: 10, color: { argb: 'FF09090B' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4F4F5' } };
    });

    dedupedAttachments.forEach((item, idx) => {
      const r = attSheet.getRow(4 + idx);
      r.getCell(1).value = idx + 1;
      r.getCell(2).value = item.refLabel;
      r.getCell(3).value = {
        text: 'Buka Lampiran Bukti Transfer',
        hyperlink: item.url,
      };
      r.getCell(3).font = { size: 10, color: { argb: 'FF1D4ED8' }, underline: true };
    });

    attSheet.getColumn(1).width = 8;
    attSheet.getColumn(2).width = 38;
    attSheet.getColumn(3).width = 34;
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

/**
 * Menghasilkan PDF Multi-Tabel & Multi-Halaman menggunakan pdf-lib,
 * dilengkapi kolom tautan lampiran serta Halaman Lampiran khusus bila ada bukti transfer.
 */
export async function generateTablePdfBuffer({
  title = 'Laporan Data',
  subtitle = '',
  columns = [],
  rows = [],
  footerRow = null,
  sections = null,
}) {
  const normalized = normalizeSections({ columns, rows, footerRow, sections });
  const maxColumnsCount = Math.max(
    1,
    ...normalized.map((s) => (s.columns || []).length)
  );
  const isLandscape = maxColumnsCount > 5;
  const pageWidth = isLandscape ? 841.89 : 595.28;
  const pageHeight = isLandscape ? 595.28 : 841.89;
  const marginX = 32;
  const usableWidth = pageWidth - marginX * 2;

  const pdfDoc = await PDFDocument.create();
  const fontReg = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let cursorY = pageHeight - 38;

  // Pemetaan nomor urut lampiran untuk referensi tabel & halaman lampiran
  const attachmentIndexByUrl = new Map();
  const attachmentRecords = [];

  const registerAttachment = (rowObj) => {
    const url = rowObj?._resolved_attachment_url;
    if (!url) return null;
    if (attachmentIndexByUrl.has(url)) {
      return attachmentIndexByUrl.get(url);
    }
    const nextNo = attachmentRecords.length + 1;
    attachmentIndexByUrl.set(url, nextNo);
    attachmentRecords.push({
      no: nextNo,
      refLabel: extractAttachmentLabelFromRow(rowObj),
      url,
    });
    return nextNo;
  };

  page.drawText(String(title).slice(0, 95), {
    x: marginX,
    y: cursorY,
    size: 13,
    font: fontBold,
    color: rgb(0.04, 0.04, 0.05),
  });
  cursorY -= 14;

  page.drawText(
    `${subtitle ? `${subtitle} · ` : ''}Dicetak: ${formatDateTimeWIB(new Date())}`.slice(0, 130),
    {
      x: marginX,
      y: cursorY,
      size: 8.5,
      font: fontReg,
      color: rgb(0.44, 0.44, 0.48),
    }
  );
  cursorY -= 20;

  for (let secIdx = 0; secIdx < normalized.length; secIdx += 1) {
    const sec = normalized[secIdx];
    const secCols = sec.columns || [];
    const secRows = sec.rows || [];
    const secFooter = sec.footerRow || null;

    if (secCols.length === 0) continue;

    const weights = secCols.map((c) => (c.widthWeight ? Number(c.widthWeight) : 1));
    const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;
    const colWidths = weights.map((w) => (w / totalWeight) * usableWidth);

    const ensureSpace = (minNeededHeight, repeatColumnHeader = false) => {
      if (cursorY < minNeededHeight) {
        page = pdfDoc.addPage([pageWidth, pageHeight]);
        cursorY = pageHeight - 38;
        if (repeatColumnHeader) {
          drawSectionColumnHeader();
        }
      }
    };

    const drawSectionColumnHeader = () => {
      page.drawRectangle({
        x: marginX,
        y: cursorY - 5,
        width: usableWidth,
        height: 18,
        color: rgb(0.95, 0.95, 0.96),
      });

      let colX = marginX;
      secCols.forEach((col, i) => {
        const w = colWidths[i];
        const text = String(col.header || '').slice(0, 32);
        const textWidth = fontBold.widthOfTextAtSize(text, 8.5);
        const drawX =
          col.align === 'right'
            ? colX + w - textWidth - 4
            : col.align === 'center'
              ? colX + (w - textWidth) / 2
              : colX + 4;

        page.drawText(text, {
          x: Math.max(colX + 2, drawX),
          y: cursorY,
          size: 8.5,
          font: fontBold,
          color: rgb(0.06, 0.06, 0.08),
        });
        colX += w;
      });

      cursorY -= 18;
    };

    ensureSpace(sec.title ? 82 : 64, false);

    if (sec.title) {
      page.drawRectangle({
        x: marginX,
        y: cursorY - 4,
        width: usableWidth,
        height: 18,
        color: rgb(0.89, 0.89, 0.91),
      });
      const secHeaderLabel = sec.subtitle
        ? `${sec.title}   (${sec.subtitle})`
        : sec.title;
      page.drawText(String(secHeaderLabel).slice(0, 110), {
        x: marginX + 5,
        y: cursorY + 1,
        size: 9.5,
        font: fontBold,
        color: rgb(0.05, 0.05, 0.07),
      });
      cursorY -= 19;
    }

    drawSectionColumnHeader();

    const drawDataRow = (rowObj, isBoldFooter = false) => {
      ensureSpace(44, true);

      const attNo = !isBoldFooter ? registerAttachment(rowObj) : null;
      const attUrl = !isBoldFooter ? rowObj?._resolved_attachment_url : null;

      if (isBoldFooter) {
        page.drawRectangle({
          x: marginX,
          y: cursorY - 4,
          width: usableWidth,
          height: 16,
          color: rgb(0.95, 0.95, 0.96),
        });
      }

      let colX = marginX;
      const activeFont = isBoldFooter ? fontBold : fontReg;
      secCols.forEach((col, i) => {
        const w = colWidths[i];

        if (col.isAttachmentLink) {
          const linkText = isBoldFooter ? '' : attNo ? `Lampiran #${attNo}` : '-';
          const textWidth = activeFont.widthOfTextAtSize(linkText, 8);
          const drawX =
            col.align === 'right'
              ? colX + w - textWidth - 4
              : col.align === 'center'
                ? colX + (w - textWidth) / 2
                : colX + 4;
          const safeX = Math.max(colX + 2, drawX);

          page.drawText(linkText, {
            x: safeX,
            y: cursorY,
            size: 8,
            font: activeFont,
            color: attNo ? rgb(0.11, 0.3, 0.85) : rgb(0.45, 0.45, 0.5),
          });

          if (attNo && attUrl) {
            addPdfClickableLinkAnnotation(
              pdfDoc,
              page,
              attUrl,
              safeX - 2,
              cursorY - 3,
              Math.min(w - 4, textWidth + 6),
              12
            );
          }

          colX += w;
          return;
        }

        const rawText = formatPdfCellText(rowObj[col.key], Boolean(col.isNumeric));
        const maxChars = Math.max(6, Math.floor(w / 4.2));
        const truncated =
          rawText.length > maxChars ? `${rawText.slice(0, maxChars - 1)}…` : rawText;
        const textWidth = activeFont.widthOfTextAtSize(truncated, 8);
        const drawX =
          col.align === 'right'
            ? colX + w - textWidth - 4
            : col.align === 'center'
              ? colX + (w - textWidth) / 2
              : colX + 4;

        page.drawText(truncated, {
          x: Math.max(colX + 2, drawX),
          y: cursorY,
          size: 8,
          font: activeFont,
          color: rgb(0.09, 0.09, 0.11),
        });
        colX += w;
      });

      page.drawLine({
        start: { x: marginX, y: cursorY - 5 },
        end: { x: marginX + usableWidth, y: cursorY - 5 },
        thickness: isBoldFooter ? 0.8 : 0.35,
        color: rgb(0.85, 0.85, 0.87),
      });

      cursorY -= 15;
    };

    if (secRows.length === 0) {
      ensureSpace(44, false);
      page.drawText('Belum ada data tercatat pada bagian ini.', {
        x: marginX + 4,
        y: cursorY,
        size: 8,
        font: fontReg,
        color: rgb(0.45, 0.45, 0.5),
      });
      cursorY -= 16;
    } else {
      for (const r of secRows) {
        drawDataRow(r, false);
      }
    }

    if (secFooter) {
      drawDataRow(secFooter, true);
    }

    cursorY -= 14;
  }

  // Tambahkan Halaman Lampiran Tautan Bukti Pembayaran apabila ada baris dengan bukti transfer
  if (attachmentRecords.length > 0) {
    page = pdfDoc.addPage([pageWidth, pageHeight]);
    cursorY = pageHeight - 38;

    page.drawText(`Halaman Lampiran Bukti Pembayaran — ${String(title).slice(0, 65)}`, {
      x: marginX,
      y: cursorY,
      size: 12,
      font: fontBold,
      color: rgb(0.04, 0.04, 0.05),
    });
    cursorY -= 14;

    page.drawText(
      'Klik tautan lampiran di bawah ini untuk membuka berkas bukti transfer terkait (berlaku 7 hari sejak dokumen dicetak).',
      {
        x: marginX,
        y: cursorY,
        size: 8,
        font: fontReg,
        color: rgb(0.44, 0.44, 0.48),
      }
    );
    cursorY -= 20;

    for (const att of attachmentRecords) {
      if (cursorY < 56) {
        page = pdfDoc.addPage([pageWidth, pageHeight]);
        cursorY = pageHeight - 38;
      }

      const headerLine = `Lampiran #${att.no} · ${att.refLabel}`.slice(0, 125);
      page.drawText(headerLine, {
        x: marginX,
        y: cursorY,
        size: 8.5,
        font: fontBold,
        color: rgb(0.08, 0.08, 0.1),
      });
      cursorY -= 12;

      const displayLink =
        att.url.length > 115 ? `${att.url.slice(0, 112)}... (Klik untuk Membuka)` : att.url;
      const linkW = fontReg.widthOfTextAtSize(displayLink, 7.5);
      page.drawText(displayLink, {
        x: marginX + 8,
        y: cursorY,
        size: 7.5,
        font: fontReg,
        color: rgb(0.11, 0.3, 0.85),
      });

      addPdfClickableLinkAnnotation(
        pdfDoc,
        page,
        att.url,
        marginX + 6,
        cursorY - 2,
        Math.min(usableWidth - 10, linkW + 6),
        11
      );

      page.drawLine({
        start: { x: marginX, y: cursorY - 5 },
        end: { x: marginX + usableWidth, y: cursorY - 5 },
        thickness: 0.3,
        color: rgb(0.86, 0.86, 0.88),
      });
      cursorY -= 16;
    }
  }

  const pdfBytes = await pdfDoc.save();
  return Buffer.from(pdfBytes);
}
