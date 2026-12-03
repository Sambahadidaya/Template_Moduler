'use server';

import { z } from 'zod';
import { enforceRateLimit } from '@security/rate-limiter';
import { requirePagePermission } from '@security/rbac-guard';
import { createSupabaseAdminClient } from '@/supabase/admin';

const proofViewRequestSchema = z.object({
  storagePath: z
    .string()
    .trim()
    .min(8)
    .max(255)
    .regex(/^proofs\/[a-zA-Z0-9/_.-]+\.webp$/, 'Lokasi berkas bukti pembayaran tidak valid.'),
  moduleId: z.enum(['form', 'finance', 'accounting']),
  pagePath: z.string().startsWith('/').max(120),
});

export async function getPaymentProofSignedUrlAction(rawInput) {
  const parsed = proofViewRequestSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || 'Permintaan pratinjau bukti tidak valid.',
    };
  }

  const rate = await enforceRateLimit('serverMutation');
  if (!rate.allowed) {
    return { ok: false, error: 'Terlalu banyak permintaan pratinjau berkas. Tunggu sesaat.' };
  }

  const guard = await requirePagePermission({
    moduleId: parsed.data.moduleId,
    pagePath: parsed.data.pagePath,
    action: 'read',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { data, error } = await supabaseAdmin.storage
      .from('payment-proofs')
      .download(parsed.data.storagePath);

    if (error || !data) {
      return { ok: false, error: 'Berkas bukti transfer tidak ditemukan pada penyimpanan.' };
    }

    const arrayBuffer = await data.arrayBuffer();
    const base64 = Buffer.from(arrayBuffer).toString('base64');

    return {
      ok: true,
      signedUrl: `data:image/webp;base64,${base64}`,
    };
  } catch {
    return { ok: false, error: 'Gagal memuat berkas bukti pembayaran.' };
  }
}
