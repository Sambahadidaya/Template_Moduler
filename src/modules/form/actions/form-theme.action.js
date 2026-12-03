'use server';

import { revalidatePath } from 'next/cache';
import { saveGlobalFormThemeSchema } from '../schemas/form.schema';
import { uploadWebpToFormAssets } from '@modules/accounting/services/payment-method.service';
import { hardenAndConvertToWebP } from '@/services/image-processor.service';
import { enforceRateLimit } from '@security/rate-limiter';
import { requirePagePermission } from '@security/rbac-guard';
import { writeAuditLog } from '@security/audit-logger';
import { createSupabaseAdminClient } from '@/supabase/admin';

async function checkFormThemeWritePermission() {
  const directGuard = await requirePagePermission({
    moduleId: 'form',
    pagePath: '/form/theme',
    action: 'write',
  });
  if (directGuard.authorized) return directGuard;

  // Fallback izin ke halaman utama modul Form bila ACL admin lama belum disegarkan
  return requirePagePermission({
    moduleId: 'form',
    pagePath: '/form',
    action: 'write',
  });
}

export async function saveGlobalPublicFormThemeAction(rawInput) {
  const parsed = saveGlobalFormThemeSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message || 'Konfigurasi tema halaman publik tidak valid.',
    };
  }

  const rate = await enforceRateLimit('serverMutation');
  if (!rate.allowed) {
    return { ok: false, error: 'Terlalu banyak permintaan penyimpanan. Coba sesaat lagi.' };
  }

  const guard = await checkFormThemeWritePermission();
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  const supabaseAdmin = createSupabaseAdminClient();

  let bgImagePath = parsed.data.clear_bg_image
    ? null
    : parsed.data.bg_image_path || parsed.data.theme_json?.bg_image_path || null;

  if (parsed.data.bg_image_base64 && !parsed.data.clear_bg_image) {
    try {
      const stripped = String(parsed.data.bg_image_base64).replace(
        /^data:image\/[a-zA-Z0-9+.-]+;base64,/,
        ''
      );
      const rawBuffer = Buffer.from(stripped, 'base64');
      const hardened = await hardenAndConvertToWebP(rawBuffer);

      bgImagePath = `backgrounds/global_${hardened.sha256.slice(0, 20)}.webp`;
      await uploadWebpToFormAssets(bgImagePath, hardened.webpBuffer);
    } catch (err) {
      return {
        ok: false,
        error: err?.message || 'Gambar latar tidak valid atau melebihi batas 2 MB.',
      };
    }
  }

  const normalizedThemeJson = {
    ...parsed.data.theme_json,
    solid_color: parsed.data.theme_json.solid_color || '#E4E4E7',
    bg_image_path: bgImagePath,
  };

  try {
    const { data: prevRow } = await supabaseAdmin
      .from('form_public_theme_settings')
      .select('bg_image_path')
      .eq('id', 1)
      .maybeSingle();

    const { data, error } = await supabaseAdmin
      .from('form_public_theme_settings')
      .upsert({
        id: 1,
        theme_json: normalizedThemeJson,
        bg_image_path: bgImagePath,
        updated_by: guard.admin.id,
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error || !data) {
      return {
        ok: false,
        error:
          'Gagal menyimpan tema halaman publik. Pastikan tabel form_public_theme_settings pada migrasi 013 sudah dijalankan di Supabase.',
      };
    }

    // Hapus berkas gambar lama jika diganti atau dihapus
    if (
      prevRow?.bg_image_path &&
      prevRow.bg_image_path !== bgImagePath
    ) {
      try {
        await supabaseAdmin.storage.from('form-assets').remove([prevRow.bg_image_path]);
      } catch {
        // Abaikan jika file lama sudah tidak ada
      }
    }

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'form',
      actionName: 'SAVE_GLOBAL_PUBLIC_FORM_THEME',
      targetTable: 'form_public_theme_settings',
      targetId: '1',
      payloadDiff: {
        base_mode: normalizedThemeJson.base_mode,
        enable_blobs: normalizedThemeJson.enable_blobs,
        enable_pattern: normalizedThemeJson.enable_pattern,
        has_bg_image: Boolean(bgImagePath),
      },
    });

    revalidatePath('/form/theme');
    revalidatePath('/f', 'layout');
    return { ok: true, settings: data };
  } catch {
    return { ok: false, error: 'Terjadi kesalahan saat menyimpan tema halaman publik.' };
  }
}
