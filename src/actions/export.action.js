'use server';

import { z } from 'zod';
import { enforceRateLimit } from '@security/rate-limiter';
import { requirePagePermission } from '@security/rbac-guard';
import { sanitizePlainText } from '@security/sanitizer';
import { writeAuditLog } from '@security/audit-logger';
import { createSupabaseAdminClient } from '@/supabase/admin';
import {
  generateExcelBuffer,
  generateTablePdfBuffer,
} from '@/services/export.service';

const SAFE_PROOF_PATH_REGEX = /^proofs\/[a-zA-Z0-9/_.-]+\.webp$/;

const exportColumnSchema = z.object({
  key: z.string().min(1).max(64),
  header: z.string().min(1).max(80),
  align: z.enum(['left', 'center', 'right']).optional().default('left'),
  isNumeric: z.boolean().optional().default(false),
  isAttachmentLink: z.boolean().optional().default(false),
  widthWeight: z.number().min(0.4).max(5).optional(),
});

const exportSectionSchema = z.object({
  title: z.string().max(140).optional().default(''),
  subtitle: z.string().max(180).optional().default(''),
  columns: z.array(exportColumnSchema).min(1).max(18),
  rows: z.array(z.record(z.string(), z.any())).max(2500),
  footerRow: z.record(z.string(), z.any()).nullable().optional().default(null),
});

const exportRequestSchema = z
  .object({
    format: z.enum(['pdf', 'xlsx']),
    moduleId: z.enum(['finance', 'accounting', 'form', 'qrcode', 'ai', 'setting']),
    pagePath: z.string().startsWith('/').max(120),
    title: z.string().min(2).max(120),
    subtitle: z.string().max(180).optional().default(''),
    filenameBase: z.string().min(2).max(80),
    excelSheetMode: z.enum(['stacked', 'sheets']).optional().default('stacked'),
    columns: z.array(exportColumnSchema).min(1).max(18).optional(),
    rows: z.array(z.record(z.string(), z.any())).max(2500).optional(),
    footerRow: z.record(z.string(), z.any()).nullable().optional().default(null),
    sections: z.array(exportSectionSchema).min(1).max(80).optional(),
  })
  .refine(
    (val) =>
      (Array.isArray(val.sections) && val.sections.length > 0) ||
      (Array.isArray(val.columns) && val.columns.length > 0),
    { message: 'Struktur tabel atau bagian (sections) ekspor wajib disertakan.' }
  );

async function attachSignedProofLinksToSections(sections = []) {
  const uniquePaths = new Set();
  for (const sec of sections) {
    for (const row of sec.rows || []) {
      const candidate = String(row?.proof_storage_path || '').trim();
      if (SAFE_PROOF_PATH_REGEX.test(candidate)) {
        uniquePaths.add(candidate);
      }
    }
  }

  if (uniquePaths.size === 0) {
    return sections;
  }

  const urlMap = new Map();
  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const pathList = Array.from(uniquePaths);
    // Buat Signed URL berlaku 7 hari (604800 detik) untuk tautan lampiran dokumen PDF/Excel
    const { data } = await supabaseAdmin.storage
      .from('payment-proofs')
      .createSignedUrls(pathList, 604800);

    if (Array.isArray(data)) {
      for (const item of data) {
        if (item?.path && item?.signedUrl) {
          urlMap.set(item.path, item.signedUrl);
        }
      }
    }
  } catch {
    // Tetap lanjutkan ekspor meskipun storage sedang tidak terjangkau
  }

  return sections.map((sec) => ({
    ...sec,
    rows: (sec.rows || []).map((row) => {
      const p = String(row?.proof_storage_path || '').trim();
      const signed = urlMap.get(p) || null;
      if (!signed) return row;
      return {
        ...row,
        _resolved_attachment_url: signed,
      };
    }),
  }));
}

export async function exportTabularDataAction(rawInput) {
  const parsed = exportRequestSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Konfigurasi ekspor dokumen tidak valid.' };
  }

  const rate = await enforceRateLimit('serverMutation');
  if (!rate.allowed) {
    return { ok: false, error: 'Terlalu banyak permintaan ekspor. Coba sesaat lagi.' };
  }

  const guard = await requirePagePermission({
    moduleId: parsed.data.moduleId,
    pagePath: parsed.data.pagePath,
    action: 'read',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  const cleanTitle = sanitizePlainText(parsed.data.title);
  const cleanSubtitle = sanitizePlainText(parsed.data.subtitle);
  const safeBase = parsed.data.filenameBase
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-')
    .slice(0, 60);

  const rawSections =
    Array.isArray(parsed.data.sections) && parsed.data.sections.length > 0
      ? parsed.data.sections
      : [
          {
            title: '',
            subtitle: '',
            columns: parsed.data.columns || [],
            rows: parsed.data.rows || [],
            footerRow: parsed.data.footerRow ?? null,
          },
        ];

  const normalizedSections = rawSections.map((sec) => ({
    title: sec.title ? sanitizePlainText(sec.title) : '',
    subtitle: sec.subtitle ? sanitizePlainText(sec.subtitle) : '',
    columns: sec.columns.map((c) => ({
      ...c,
      header: sanitizePlainText(c.header),
    })),
    rows: sec.rows || [],
    footerRow: sec.footerRow ?? null,
  }));

  const totalRowCount = normalizedSections.reduce((acc, s) => acc + s.rows.length, 0);
  if (totalRowCount > 6000) {
    return {
      ok: false,
      error: 'Jumlah baris melebihi batas maksimum sekali ekspor (6.000 baris).',
    };
  }

  try {
    const hydratedSections = await attachSignedProofLinksToSections(normalizedSections);
    const isExcel = parsed.data.format === 'xlsx';
    const buffer = isExcel
      ? await generateExcelBuffer({
          title: cleanTitle,
          subtitle: cleanSubtitle,
          sections: hydratedSections,
          excelSheetMode: parsed.data.excelSheetMode,
        })
      : await generateTablePdfBuffer({
          title: cleanTitle,
          subtitle: cleanSubtitle,
          sections: hydratedSections,
        });

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: parsed.data.moduleId,
      actionName: isExcel ? 'EXPORT_EXCEL' : 'EXPORT_PDF',
      targetTable: parsed.data.pagePath,
      targetId: safeBase,
      payloadDiff: {
        rowCount: totalRowCount,
        sectionCount: hydratedSections.length,
        format: parsed.data.format,
      },
    });

    return {
      ok: true,
      base64Data: buffer.toString('base64'),
      mimeType: isExcel
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : 'application/pdf',
      downloadName: `${safeBase}.${isExcel ? 'xlsx' : 'pdf'}`,
    };
  } catch {
    return { ok: false, error: 'Gagal menyusun dokumen ekspor.' };
  }
}
