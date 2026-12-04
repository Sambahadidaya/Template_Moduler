'use server';

import { revalidatePath } from 'next/cache';
import {
  deleteQrDesignTemplateSchema,
  qrDesignTemplateSchema,
  setDefaultQrDesignTemplateSchema,
} from '../schemas/qrcode.schema';
import { requirePagePermission } from '@security/rbac-guard';
import { sanitizePlainText } from '@security/sanitizer';
import { hardenAndConvertToWebP } from '@/services/image-processor.service';
import { writeAuditLog } from '@security/audit-logger';
import { createSupabaseServerClient } from '@/supabase/server';

export async function saveQrDesignTemplateAction(rawInput) {
  const parsed = qrDesignTemplateSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || 'Konfigurasi template desain QR tidak valid.',
    };
  }

  const isUpdate = Boolean(parsed.data.id);
  const guard = await requirePagePermission({
    moduleId: 'qrcode',
    pagePath: '/qrcode/design',
    action: isUpdate ? 'edit' : 'write',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  const safeName = sanitizePlainText(parsed.data.name);
  if (!safeName) {
    return { ok: false, error: 'Nama template desain QR wajib diisi.' };
  }

  // Upload hardening untuk logo tengah QR (file-type magic bytes + sharp WebP strip EXIF)
  let logoDataWebp = parsed.data.clear_logo ? null : parsed.data.logo_data_webp || null;
  if (parsed.data.logo_raw_base64 && !parsed.data.clear_logo) {
    try {
      const cleanedBase64 = String(parsed.data.logo_raw_base64).replace(
        /^data:image\/[a-zA-Z0-9+.-]+;base64,/,
        ''
      );
      const rawBuffer = Buffer.from(cleanedBase64, 'base64');
      const hardened = await hardenAndConvertToWebP(rawBuffer);
      logoDataWebp = `data:image/webp;base64,${hardened.webpBuffer.toString('base64')}`;
    } catch (err) {
      return {
        ok: false,
        error: err?.message || 'File logo tidak valid atau gagal diproses menjadi WebP aman.',
      };
    }
  }

  const payload = {
    name: safeName,
    is_default: Boolean(parsed.data.is_default),
    fg_color: parsed.data.fg_color,
    eye_color: parsed.data.eye_color || null,
    bg_color: parsed.data.bg_color,
    bg_transparent: Boolean(parsed.data.bg_transparent),
    dot_style: parsed.data.dot_style,
    eye_style: parsed.data.eye_style,
    error_correction: parsed.data.error_correction,
    quiet_zone: parsed.data.quiet_zone,
    qr_size_px: parsed.data.qr_size_px,
    frame_shape: parsed.data.frame_shape,
    border_radius_px: parsed.data.border_radius_px,
    frame_padding_px: parsed.data.frame_padding_px,
    frame_border_width: parsed.data.frame_border_width,
    frame_border_color: parsed.data.frame_border_color,
    use_logo: Boolean(parsed.data.use_logo && logoDataWebp),
    logo_data_webp: logoDataWebp,
    logo_size_percent: parsed.data.logo_size_percent,
    logo_shape: parsed.data.logo_shape,
    logo_border_radius_px: parsed.data.logo_border_radius_px,
    logo_bg_padding: Boolean(parsed.data.logo_bg_padding),
    show_text: Boolean(parsed.data.show_text),
    text_mode: parsed.data.text_mode,
    static_text: sanitizePlainText(parsed.data.static_text),
    dynamic_template: sanitizePlainText(parsed.data.dynamic_template || '{{qr_name}}'),
    text_position: parsed.data.text_position,
    text_align: parsed.data.text_align,
    text_offset_x: parsed.data.text_offset_x,
    text_offset_y: parsed.data.text_offset_y,
    font_family: parsed.data.font_family,
    font_size: parsed.data.font_size,
    font_bold: Boolean(parsed.data.font_bold),
    font_italic: Boolean(parsed.data.font_italic),
    font_underline: Boolean(parsed.data.font_underline),
    text_color: parsed.data.text_color,
    letter_spacing: parsed.data.letter_spacing,
    updated_by: guard.admin.id,
    updated_at: new Date().toISOString(),
  };

  try {
    const supabase = await createSupabaseServerClient();

    if (payload.is_default) {
      await supabase
        .from('qr_design_templates')
        .update({ is_default: false })
        .eq('is_default', true);
    }

    let savedRow = null;
    if (isUpdate) {
      const { data, error } = await supabase
        .from('qr_design_templates')
        .update(payload)
        .eq('id', parsed.data.id)
        .select('*')
        .single();
      if (error || !data) {
        return { ok: false, error: 'Gagal memperbarui template desain QR.' };
      }
      savedRow = data;
    } else {
      const { data, error } = await supabase
        .from('qr_design_templates')
        .insert(payload)
        .select('*')
        .single();
      if (error || !data) {
        return { ok: false, error: 'Gagal membuat template desain QR baru.' };
      }
      savedRow = data;
    }

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'qrcode',
      actionName: isUpdate ? 'UPDATE_QR_DESIGN_TEMPLATE' : 'CREATE_QR_DESIGN_TEMPLATE',
      targetTable: 'qr_design_templates',
      targetId: savedRow.id,
      payloadDiff: {
        name: savedRow.name,
        is_default: savedRow.is_default,
        dot_style: savedRow.dot_style,
        frame_shape: savedRow.frame_shape,
        use_logo: savedRow.use_logo,
        show_text: savedRow.show_text,
      },
    });

    revalidatePath('/qrcode');
    revalidatePath('/qrcode/create');
    revalidatePath('/qrcode/design');
    revalidatePath('/finance/design-kwt-inv');

    return { ok: true, template: savedRow };
  } catch {
    return { ok: false, error: 'Terjadi kesalahan koneksi saat menyimpan template desain QR.' };
  }
}

export async function setDefaultQrDesignTemplateAction(rawInput) {
  const parsed = setDefaultQrDesignTemplateSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'ID template desain QR tidak valid.' };
  }

  const guard = await requirePagePermission({
    moduleId: 'qrcode',
    pagePath: '/qrcode/design',
    action: 'edit',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  try {
    const supabase = await createSupabaseServerClient();

    await supabase
      .from('qr_design_templates')
      .update({ is_default: false })
      .eq('is_default', true);

    const { data, error } = await supabase
      .from('qr_design_templates')
      .update({
        is_default: true,
        updated_by: guard.admin.id,
        updated_at: new Date().toISOString(),
      })
      .eq('id', parsed.data.id)
      .select('id, name')
      .single();

    if (error || !data) {
      return { ok: false, error: 'Gagal menetapkan template default.' };
    }

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'qrcode',
      actionName: 'SET_DEFAULT_QR_TEMPLATE',
      targetTable: 'qr_design_templates',
      targetId: data.id,
      payloadDiff: { name: data.name, is_default: true },
    });

    revalidatePath('/qrcode');
    revalidatePath('/qrcode/create');
    revalidatePath('/qrcode/design');
    revalidatePath('/finance/design-kwt-inv');

    return { ok: true, templateId: data.id };
  } catch {
    return { ok: false, error: 'Terjadi kesalahan saat mengubah template default.' };
  }
}

export async function deleteQrDesignTemplateAction(rawInput) {
  const parsed = deleteQrDesignTemplateSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'ID template desain QR tidak valid.' };
  }

  const guard = await requirePagePermission({
    moduleId: 'qrcode',
    pagePath: '/qrcode/design',
    action: 'delete',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  try {
    const supabase = await createSupabaseServerClient();

    const { data: allTemplates } = await supabase
      .from('qr_design_templates')
      .select('id, name, is_default')
      .order('updated_at', { ascending: false });

    if (!Array.isArray(allTemplates) || allTemplates.length <= 1) {
      return {
        ok: false,
        error: 'Minimal harus tersisa 1 template desain QR aktif.',
      };
    }

    const target = allTemplates.find((t) => t.id === parsed.data.id);
    if (!target) {
      return { ok: false, error: 'Template desain QR tidak ditemukan.' };
    }

    const { error } = await supabase
      .from('qr_design_templates')
      .delete()
      .eq('id', parsed.data.id);

    if (error) {
      return { ok: false, error: 'Gagal menghapus template desain QR.' };
    }

    // Jika yang dihapus adalah template default, promosikan template lain menjadi default
    if (target.is_default) {
      const fallback = allTemplates.find((t) => t.id !== parsed.data.id);
      if (fallback) {
        await supabase
          .from('qr_design_templates')
          .update({ is_default: true })
          .eq('id', fallback.id);
      }
    }

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'qrcode',
      actionName: 'HARD_DELETE_QR_TEMPLATE',
      targetTable: 'qr_design_templates',
      targetId: parsed.data.id,
      payloadDiff: { deleted_name: target.name },
    });

    revalidatePath('/qrcode');
    revalidatePath('/qrcode/create');
    revalidatePath('/qrcode/design');
    revalidatePath('/finance/design-kwt-inv');

    return { ok: true, deletedId: parsed.data.id };
  } catch {
    return { ok: false, error: 'Terjadi kesalahan saat menghapus template desain QR.' };
  }
}
