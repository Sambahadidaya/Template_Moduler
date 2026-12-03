'use server';

import { revalidatePath } from 'next/cache';
import { printTemplatePayloadSchema } from '../schemas/template.schema';
import {
  DEFAULT_RECEIPT_TEMPLATE,
  SAMPLE_PREVIEW_BINDINGS,
} from '../services/canvas-serializer';
import { hardenAndConvertToWebP } from '@/services/image-processor.service';
import { generateCanvasDocumentPdf } from '@/services/pdf-generator.service';
import { enforceRateLimit } from '@security/rate-limiter';
import { requirePagePermission } from '@security/rbac-guard';
import { sanitizePlainText } from '@security/sanitizer';
import { writeAuditLog } from '@security/audit-logger';
import { createSupabaseServerClient } from '@/supabase/server';
import { createSupabaseAdminClient } from '@/supabase/admin';

async function sanitizeLayoutElements(layoutElements = []) {
  const sanitized = [];
  for (const el of layoutElements) {
    if (el.type === 'image' && el.imageDataUrl && String(el.imageDataUrl).startsWith('data:image/')) {
      const stripped = String(el.imageDataUrl).replace(
        /^data:image\/[a-zA-Z0-9+.-]+;base64,/,
        ''
      );
      const rawBuf = Buffer.from(stripped, 'base64');
      const hardened = await hardenAndConvertToWebP(rawBuf);
      sanitized.push({
        ...el,
        label: sanitizePlainText(el.label || 'Gambar'),
        imageDataUrl: `data:image/webp;base64,${hardened.webpBuffer.toString('base64')}`,
      });
    } else {
      sanitized.push({
        ...el,
        label: sanitizePlainText(el.label || 'Elemen'),
        text: el.text !== undefined ? sanitizePlainText(el.text) : el.text,
        qrContent: el.qrContent !== undefined ? sanitizePlainText(el.qrContent) : el.qrContent,
        barcodeContent:
          el.barcodeContent !== undefined ? sanitizePlainText(el.barcodeContent) : el.barcodeContent,
      });
    }
  }
  return sanitized;
}

export async function getActivePrintTemplateAction(templateType = 'kwitansi') {
  try {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase
      .from('print_templates')
      .select('*')
      .eq('template_type', templateType)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (data) {
      return {
        ...DEFAULT_RECEIPT_TEMPLATE,
        ...data,
        layout_json: Array.isArray(data.layout_json)
          ? data.layout_json
          : DEFAULT_RECEIPT_TEMPLATE.layout_json,
      };
    }
  } catch {
    // Fallback standar jika tabel/kolom belum dimigrasikan
  }

  return { ...DEFAULT_RECEIPT_TEMPLATE, template_type: templateType };
}

export async function savePrintTemplateAction(rawInput) {
  const parsed = printTemplatePayloadSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || 'Konfigurasi template tidak valid.',
    };
  }

  const rate = await enforceRateLimit('serverMutation');
  if (!rate.allowed) {
    return { ok: false, error: 'Terlalu banyak permintaan penyimpanan.' };
  }

  const guard = await requirePagePermission({
    moduleId: 'finance',
    pagePath: '/finance/design-kwt-inv',
    action: 'write',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  const cleanName = sanitizePlainText(parsed.data.name);

  let sanitizedLayout = parsed.data.layout_json;
  try {
    sanitizedLayout = await sanitizeLayoutElements(parsed.data.layout_json);
  } catch (err) {
    return {
      ok: false,
      error: err?.message || 'Salah satu elemen gambar tidak valid atau melebihi batas ukuran.',
    };
  }

  let storagePath = parsed.data.clear_background
    ? null
    : parsed.data.bg_storage_path || null;
  let webpDataUri = parsed.data.clear_background
    ? null
    : parsed.data.bg_data_webp || null;

  if (parsed.data.bg_raw_base64 && !parsed.data.clear_background) {
    try {
      const stripped = parsed.data.bg_raw_base64.replace(
        /^data:image\/[a-zA-Z0-9+.-]+;base64,/,
        ''
      );
      const rawBuffer = Buffer.from(stripped, 'base64');
      const hardened = await hardenAndConvertToWebP(rawBuffer);

      webpDataUri = `data:image/webp;base64,${hardened.webpBuffer.toString('base64')}`;
      storagePath = `backgrounds/${parsed.data.template_type}_${hardened.sha256.slice(0, 16)}.webp`;

      const supabaseAdmin = createSupabaseAdminClient();
      await supabaseAdmin.storage
        .from('template-backgrounds')
        .upload(storagePath, hardened.webpBuffer, {
          contentType: 'image/webp',
          upsert: true,
        });
    } catch (err) {
      return {
        ok: false,
        error: err?.message || 'Gambar latar tidak valid atau melebihi 2 MB.',
      };
    }
  }

  try {
    const supabase = await createSupabaseServerClient();
    const payload = {
      template_type: parsed.data.template_type,
      name: cleanName,
      paper_width_mm: parsed.data.paper_width_mm,
      paper_height_mm: parsed.data.paper_height_mm,
      bg_color: parsed.data.bg_color.toUpperCase(),
      text_color: parsed.data.text_color.toUpperCase(),
      bg_fit: parsed.data.bg_fit,
      bg_rotation: parsed.data.bg_rotation,
      bg_scale: parsed.data.bg_scale,
      bg_opacity: parsed.data.bg_opacity,
      bg_overlay_dim: parsed.data.bg_overlay_dim,
      bg_storage_path: storagePath,
      bg_data_webp: webpDataUri,
      layout_json: sanitizedLayout,
      is_default: parsed.data.is_default,
      updated_by: guard.admin.id,
      updated_at: new Date().toISOString(),
    };

    if (parsed.data.id) {
      payload.id = parsed.data.id;
    }

    let { data, error } = await supabase
      .from('print_templates')
      .upsert(payload)
      .select()
      .single();

    if (error) {
      const { bg_opacity, bg_overlay_dim, ...legacyPayload } = payload;
      const retry = await supabase
        .from('print_templates')
        .upsert(legacyPayload)
        .select()
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (error || !data) {
      return {
        ok: false,
        error: 'Gagal menyimpan template. Pastikan migrasi 014 sudah dijalankan di Supabase.',
      };
    }

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'finance',
      actionName: 'SAVE_PRINT_TEMPLATE',
      targetTable: 'print_templates',
      targetId: data.id,
      payloadDiff: {
        name: cleanName,
        template_type: data.template_type,
        bg_color: data.bg_color,
        bg_opacity: parsed.data.bg_opacity,
        bg_overlay_dim: parsed.data.bg_overlay_dim,
        has_bg_image: Boolean(storagePath),
        elements_count: sanitizedLayout.length,
      },
    });

    revalidatePath('/finance/design-kwt-inv');
    revalidatePath('/finance/documents');
    return { ok: true, template: data };
  } catch {
    return { ok: false, error: 'Gagal menghubungi penyimpanan template.' };
  }
}

export async function previewPrintTemplatePdfAction(rawInput) {
  const parsed = printTemplatePayloadSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || 'Konfigurasi pratinjau template tidak valid.',
    };
  }

  const guard = await requirePagePermission({
    moduleId: 'finance',
    pagePath: '/finance/design-kwt-inv',
    action: 'read',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  try {
    const docPrefix = parsed.data.template_type === 'invoice' ? 'INV' : 'KWT';
    const sampleBindings = {
      ...SAMPLE_PREVIEW_BINDINGS,
      document_number: `${docPrefix}-CONTOH-000001`,
    };

    const rendered = await generateCanvasDocumentPdf({
      template: parsed.data,
      bindings: sampleBindings,
    });

    return {
      ok: true,
      documentNumber: sampleBindings.document_number,
      base64Pdf: rendered.base64Pdf,
      qrSignature: rendered.qrSignature,
    };
  } catch {
    return { ok: false, error: 'Gagal menghasilkan dokumen PDF pratinjau.' };
  }
}
