'use server';

import { revalidatePath } from 'next/cache';
import { createQrcodeSchema, deleteQrcodeSchema } from '../schemas/qrcode.schema';
import { detectQrContentType } from '../services/qr-renderer.service';
import { requirePagePermission } from '@security/rbac-guard';
import { sanitizePlainText } from '@security/sanitizer';
import { writeAuditLog } from '@security/audit-logger';
import { createSupabaseServerClient } from '@/supabase/server';

export async function createQrcodeAction(rawInput) {
  const parsed = createQrcodeSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || 'Input data QR Code tidak valid.',
    };
  }

  const guard = await requirePagePermission({
    moduleId: 'qrcode',
    pagePath: '/qrcode/create',
    action: 'write',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  const safeName = sanitizePlainText(parsed.data.qr_name);
  const safeContent = String(parsed.data.qr_content || '').trim();
  if (!safeName || !safeContent) {
    return { ok: false, error: 'Nama QR dan Isi QR wajib diisi.' };
  }

  const contentType = detectQrContentType(safeContent);

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from('qr_codes')
      .insert({
        qr_code_no: parsed.data.qr_code_no,
        qr_name: safeName,
        qr_content: safeContent,
        content_type: contentType,
        created_by: guard.admin.id,
      })
      .select('id, qr_code_no, qr_name, qr_content, content_type, created_at, updated_at')
      .single();

    if (error || !data) {
      return { ok: false, error: 'Gagal menyimpan data QR Code ke basis data.' };
    }

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'qrcode',
      actionName: 'CREATE_QRCODE',
      targetTable: 'qr_codes',
      targetId: data.id,
      payloadDiff: {
        qr_code_no: data.qr_code_no,
        qr_name: data.qr_name,
        content_type: data.content_type,
      },
    });

    revalidatePath('/qrcode');
    revalidatePath('/qrcode/create');

    return { ok: true, qrcode: data };
  } catch {
    return { ok: false, error: 'Terjadi kesalahan koneksi saat menyimpan QR Code.' };
  }
}

export async function deleteQrcodeAction(rawInput) {
  const parsed = deleteQrcodeSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'ID QR Code tidak valid.' };
  }

  const guard = await requirePagePermission({
    moduleId: 'qrcode',
    pagePath: '/qrcode/create',
    action: 'delete',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  try {
    const supabase = await createSupabaseServerClient();

    const { data: existing } = await supabase
      .from('qr_codes')
      .select('id, qr_code_no, qr_name, qr_content')
      .eq('id', parsed.data.id)
      .maybeSingle();

    if (!existing) {
      return { ok: false, error: 'Data QR Code tidak ditemukan.' };
    }

    const { error } = await supabase
      .from('qr_codes')
      .delete()
      .eq('id', parsed.data.id);

    if (error) {
      return { ok: false, error: 'Gagal menghapus data QR Code.' };
    }

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'qrcode',
      actionName: 'HARD_DELETE_QRCODE',
      targetTable: 'qr_codes',
      targetId: parsed.data.id,
      payloadDiff: {
        deleted_snapshot: {
          qr_code_no: existing.qr_code_no,
          qr_name: existing.qr_name,
          qr_content_preview: String(existing.qr_content || '').slice(0, 120),
        },
      },
    });

    revalidatePath('/qrcode');
    revalidatePath('/qrcode/create');

    return { ok: true, deletedId: parsed.data.id };
  } catch {
    return { ok: false, error: 'Terjadi kesalahan jaringan saat menghapus QR Code.' };
  }
}
