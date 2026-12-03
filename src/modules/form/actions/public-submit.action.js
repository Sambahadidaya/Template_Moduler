'use server';

import { publicFormSubmissionSchema, validateDynamicAnswers } from '../schemas/form.schema';
import { processAndStorePaymentProof } from '../services/proof-upload.service';
import { computeFormPricing } from '@/lib/currency';
import { enforceRateLimit } from '@security/rate-limiter';
import { sanitizeObjectStrings, sanitizePlainText } from '@security/sanitizer';
import { createSupabaseAdminClient } from '@/supabase/admin';
import { dispatchRealtimeFormGmailNotification } from '@modules/setting/services/gas-webhook.service';

/**
 * Server Action Pengiriman Formulir Publik (/f/[slug]).
 * WAJIB menyimpan dengan status awal 'pending' dan TIDAK BOLEH menyentuh saldo kas/jurnal.
 */
export async function submitPublicFormAction(rawInput) {
  const parsed = publicFormSubmissionSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || 'Mohon periksa kembali isian formulir Anda.',
    };
  }

  const rate = await enforceRateLimit('publicFormSubmit', parsed.data.form_id);
  if (!rate.allowed) {
    return {
      ok: false,
      error: 'Terlalu banyak pengiriman dari koneksi Anda. Silakan tunggu beberapa menit.',
    };
  }

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { data: formRow, error: formCheckErr } = await supabaseAdmin
      .from('dynamic_forms')
      .select('*, form_fields(*)')
      .eq('id', parsed.data.form_id)
      .eq('is_published', true)
      .single();

    if (formCheckErr || !formRow) {
      return { ok: false, error: 'Formulir ini sedang dinonaktifkan atau tidak ditemukan.' };
    }

    const answerValidation = validateDynamicAnswers(
      formRow.form_fields || [],
      parsed.data.answers || {}
    );
    if (!answerValidation.valid) {
      return { ok: false, error: answerValidation.error };
    }

    const isStandardForm = formRow.form_type === 'standard';

    // Resolusi Metode Pembayaran -> Akun COA tujuan (khusus formulir pembayaran)
    let resolvedPaymentMethodId = null;
    let resolvedPaymentCoaId = isStandardForm ? null : parsed.data.payment_coa_id || null;

    if (!isStandardForm) {
      if (parsed.data.payment_method_id) {
        const { data: pmRow } = await supabaseAdmin
          .from('payment_methods')
          .select('id, coa_id, is_active')
          .eq('id', parsed.data.payment_method_id)
          .eq('is_active', true)
          .maybeSingle();

        if (!pmRow) {
          return { ok: false, error: 'Metode pembayaran yang dipilih tidak aktif atau tidak valid.' };
        }

        const allowedPmIds = Array.isArray(formRow.allowed_payment_method_ids)
          ? formRow.allowed_payment_method_ids
          : [];
        if (allowedPmIds.length > 0 && !allowedPmIds.includes(pmRow.id)) {
          return { ok: false, error: 'Metode pembayaran tidak diizinkan pada formulir ini.' };
        }

        resolvedPaymentMethodId = pmRow.id;
        resolvedPaymentCoaId = pmRow.coa_id;
      }

      if (!resolvedPaymentCoaId) {
        return { ok: false, error: 'Silakan pilih metode pembayaran yang tersedia.' };
      }
    }

    const requireProof = isStandardForm
      ? false
      : typeof formRow.require_payment_proof === 'boolean'
        ? formRow.require_payment_proof
        : true;
    const rawProof = isStandardForm ? '' : String(parsed.data.proof_base64 || '').trim();

    if (requireProof && rawProof.length < 32) {
      return { ok: false, error: 'Bukti pembayaran wajib diunggah untuk formulir ini.' };
    }

    let uploadedProof = null;
    if (!isStandardForm && rawProof.length >= 32) {
      uploadedProof = await processAndStorePaymentProof(
        rawProof,
        parsed.data.form_id.slice(0, 8)
      );
    }

    const cleanName = sanitizePlainText(parsed.data.respondent_name);
    const cleanEmail = sanitizePlainText(parsed.data.respondent_email || '');
    const cleanAnswers = sanitizeObjectStrings(parsed.data.answers || {});

    const enableQty = isStandardForm
      ? false
      : typeof formRow.enable_qty === 'boolean'
        ? formRow.enable_qty
        : Boolean(formRow.allow_variable_qty);
    const requestedQty = parsed.data.qty || 1;
    const clampedQty = enableQty
      ? Math.max(1, Math.min(requestedQty, Number(formRow.max_qty || 1)))
      : 1;

    const pricing = isStandardForm
      ? { grossAmount: '0.00', discountAmount: '0.00', netAmount: '0.00' }
      : computeFormPricing({
          unitAmount: formRow.unit_amount,
          qty: clampedQty,
          discountType: formRow.discount_type || 'none',
          discountValue: formRow.discount_value || '0.00',
        });

    const insertPayload = {
      form_id: formRow.id,
      respondent_name: cleanName,
      respondent_email: cleanEmail || null,
      answers_json: cleanAnswers,
      payment_method_id: resolvedPaymentMethodId,
      payment_coa_id: resolvedPaymentCoaId,
      qty: clampedQty,
      unit_amount: isStandardForm ? '0.00' : formRow.unit_amount,
      gross_amount: pricing.grossAmount,
      discount_amount: pricing.discountAmount,
      amount: pricing.netAmount,
      proof_storage_path: uploadedProof?.storagePath || null,
      proof_sha256: uploadedProof?.sha256 || null,
      status: isStandardForm ? 'valid' : 'pending',
    };

    let { data: inserted, error: insertErr } = await supabaseAdmin
      .from('form_submissions')
      .insert(insertPayload)
      .select('id, submission_number, status, amount, submitted_at')
      .single();

    // Fallback kompatibilitas bila kolom migrasi 013 belum dieksekusi namun tanpa diskon
    if (insertErr && pricing.discountAmount === '0.00' && uploadedProof) {
      const {
        payment_method_id: _pm,
        gross_amount: _ga,
        discount_amount: _da,
        ...legacyPayload
      } = insertPayload;
      const retry = await supabaseAdmin
        .from('form_submissions')
        .insert(legacyPayload)
        .select('id, submission_number, status, amount, submitted_at')
        .single();
      inserted = retry.data;
      insertErr = retry.error;
    }

    if (insertErr || !inserted) {
      return {
        ok: false,
        error: 'Gagal menyimpan pendaftaran Anda. Pastikan migrasi database terbaru sudah aktif.',
      };
    }

    // Kirim notifikasi Gmail otomatis via Google Apps Script (non-blocking fail-safe)
    try {
      await dispatchRealtimeFormGmailNotification({
        formId: formRow.id,
        formTitle: formRow.title || 'Formulir Publik',
        submissionNumber: inserted.submission_number,
        respondentName: cleanName,
        respondentEmail: cleanEmail,
        amount: inserted.amount,
        qty: clampedQty,
        answers: cleanAnswers,
      });
    } catch {
      // Jangan batalkan pendaftaran responden jika webhook GAS sedang sibuk
    }

    // Jangan kembalikan nomor registrasi internal ke klien publik (anti kebocoran sequence)
    return {
      ok: true,
      status: inserted.status,
    };
  } catch (err) {
    return {
      ok: false,
      error: err?.message || 'Berkas bukti pembayaran tidak valid.',
    };
  }
}
