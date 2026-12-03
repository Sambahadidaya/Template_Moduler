import { hardenAndConvertToWebP } from '@/services/image-processor.service';
import { createSupabaseAdminClient } from '@/supabase/admin';

const ASSET_BUCKET = 'form-assets';

export async function ensureFormAssetsBucketExists(supabaseAdmin) {
  try {
    await supabaseAdmin.storage.createBucket(ASSET_BUCKET, {
      public: false,
      fileSizeLimit: 2097152,
      allowedMimeTypes: ['image/webp'],
    });
  } catch {
    // Bucket sudah ada
  }
}

/**
 * Mengunggah berkas gambar ke bucket privat form-assets (otomatis membuat bucket bila belum tersedia).
 */
export async function uploadWebpToFormAssets(storagePath, webpBuffer) {
  const supabaseAdmin = createSupabaseAdminClient();
  let { error } = await supabaseAdmin.storage
    .from(ASSET_BUCKET)
    .upload(storagePath, webpBuffer, {
      contentType: 'image/webp',
      upsert: true,
    });

  if (error) {
    await ensureFormAssetsBucketExists(supabaseAdmin);
    const retry = await supabaseAdmin.storage
      .from(ASSET_BUCKET)
      .upload(storagePath, webpBuffer, {
        contentType: 'image/webp',
        upsert: true,
      });
    error = retry.error;
  }

  if (error) {
    throw new Error('Gagal menyimpan gambar ke penyimpanan aman. Pastikan migrasi 013 sudah dijalankan.');
  }

  return storagePath;
}

/**
 * Mengunggah gambar QRIS (dikonversi ke WebP murni & bebas EXIF) ke bucket privat form-assets.
 */
export async function uploadQrisImageToStorage(base64DataUrl, refPrefix = 'qris') {
  const cleaned = String(base64DataUrl || '').replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
  const rawBuffer = Buffer.from(cleaned, 'base64');
  const hardened = await hardenAndConvertToWebP(rawBuffer);

  const safePrefix =
    String(refPrefix || 'qris')
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '')
      .slice(0, 20) || 'qris';

  const storagePath = `qris/${safePrefix}_${hardened.sha256.slice(0, 16)}.webp`;
  await uploadWebpToFormAssets(storagePath, hardened.webpBuffer);

  return {
    storagePath,
    sha256: hardened.sha256,
  };
}

/**
 * Membaca berkas gambar dari bucket privat form-assets di sisi server lalu mengembalikannya
 * sebagai Data URI (`data:image/webp;base64,...`) sehingga:
 *   1. Patuh penuh pada Content-Security-Policy ketat (`img-src 'self' data: blob:`)
 *   2. Nol kebocoran URL infrastruktur Supabase ke browser (ADR-002).
 */
export async function createFormAssetSignedUrl(storagePath) {
  if (!storagePath || typeof storagePath !== 'string') return null;
  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { data, error } = await supabaseAdmin.storage
      .from(ASSET_BUCKET)
      .download(storagePath);

    if (error || !data) return null;
    const arrayBuffer = await data.arrayBuffer();
    const base64 = Buffer.from(arrayBuffer).toString('base64');
    return `data:image/webp;base64,${base64}`;
  } catch {
    return null;
  }
}

/**
 * Membaca daftar Master Metode Pembayaran beserta relasi akun COA-nya
 * dan menyertakan Data URI aman untuk metode bertipe QRIS.
 */
export async function listPaymentMethods({ onlyActive = false } = {}) {
  try {
    const supabaseAdmin = createSupabaseAdminClient();
    let query = supabaseAdmin
      .from('payment_methods')
      .select('*, coa_accounts(id, code, name, account_type)')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (onlyActive) {
      query = query.eq('is_active', true);
    }

    const { data, error } = await query;
    if (!error && Array.isArray(data)) {
      const hydrated = await Promise.all(
        data.map(async (row) => {
          const qrisUrl =
            row.method_type === 'qris' && row.qris_image_path
              ? await createFormAssetSignedUrl(row.qris_image_path)
              : null;

          return {
            ...row,
            coa_code: row.coa_accounts?.code || '-',
            coa_name: row.coa_accounts?.name || '-',
            qris_signed_url: qrisUrl,
          };
        })
      );
      return hydrated;
    }
  } catch {
    // Kembalikan array kosong bila tabel belum dimigrasikan
  }

  return [];
}
