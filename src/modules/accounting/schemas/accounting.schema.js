import { z } from 'zod';
import { numericAmountSchema, uuidSchema } from '@/schemas/common.schema';
import { toScaledCentsBigInt } from '@/lib/currency';

export const ADJUSTMENT_TYPES = [
  { value: 'accrued_revenue', label: 'Pendapatan Masih Harus Diterima (Akrual)' },
  { value: 'accrued_expense', label: 'Beban Masih Harus Dibayar (Akrual)' },
  { value: 'prepaid_expense', label: 'Beban Dibayar di Muka' },
  { value: 'unearned_revenue', label: 'Pendapatan Diterima di Muka' },
  { value: 'depreciation', label: 'Penyusutan Aset Tetap' },
  { value: 'supplies', label: 'Pemakaian Perlengkapan' },
  { value: 'other', label: 'Penyesuaian Akhir Periode Lainnya' },
];

export const coaAccountSchema = z.object({
  id: uuidSchema.optional(),
  code: z
    .string()
    .trim()
    .min(3, 'Kode akun minimal 3 karakter')
    .max(16, 'Kode akun maksimal 16 karakter')
    .regex(/^[0-9A-Za-z-]+$/, 'Kode akun hanya boleh huruf, angka, dan tanda hubung'),
  name: z.string().trim().min(3, 'Nama akun minimal 3 karakter').max(120),
  account_type: z.enum(['asset', 'liability', 'equity', 'revenue', 'expense', 'budget']),
  normal_balance: z.enum(['debit', 'credit']),
  is_payment_method: z.boolean().default(false),
  is_active: z.boolean().default(true),
  sort_order: z.coerce.number().int().min(0).max(32000).default(10),
});

export const deleteCoaAccountSchema = z.object({
  id: uuidSchema,
});

export const journalLineSchema = z.object({
  line_no: z.number().int().min(1).max(32000).optional(),
  coa_id: uuidSchema,
  debit: numericAmountSchema.default('0.00'),
  credit: numericAmountSchema.default('0.00'),
  dimension: z.enum(['accrual', 'budget', 'audit']).default('accrual'),
  memo: z.string().trim().max(240).optional().default(''),
});

function validateBalancedAccrualLines(lines, ctx) {
  let accrualDebit = 0n;
  let accrualCredit = 0n;
  let budgetDebit = 0n;
  let budgetCredit = 0n;

  for (const line of lines) {
    const d = toScaledCentsBigInt(line.debit);
    const c = toScaledCentsBigInt(line.credit);
    if ((line.dimension || 'accrual') === 'accrual') {
      accrualDebit += d;
      accrualCredit += c;
    } else if (line.dimension === 'budget') {
      budgetDebit += d;
      budgetCredit += c;
    }
  }

  if (accrualDebit <= 0n || accrualDebit !== accrualCredit) {
    ctx.addIssue({
      code: 'custom',
      path: ['lines'],
      message: 'Total Debit wajib sama dengan Total Kredit dan lebih dari Rp 0.',
    });
  }

  if (budgetDebit !== budgetCredit) {
    ctx.addIssue({
      code: 'custom',
      path: ['lines'],
      message: 'Total Debit dan Kredit pada dimensi anggaran wajib seimbang.',
    });
  }
}

export const manualJournalEntrySchema = z
  .object({
    entry_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal jurnal harus YYYY-MM-DD'),
    entry_mode: z.enum(['double', 'triple', 'fourple']).default('double'),
    description: z.string().trim().min(4, 'Uraian jurnal minimal 4 karakter').max(300),
    receipt_hash_sha256: z.string().max(64).optional().nullable(),
    lines: z.array(journalLineSchema).min(2, 'Jurnal minimal terdiri dari 2 baris'),
  })
  .superRefine((data, ctx) => validateBalancedAccrualLines(data.lines, ctx));

export const adjustingEntrySchema = z
  .object({
    entry_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal harus YYYY-MM-DD'),
    period_ym: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Periode harus YYYY-MM'),
    adjustment_type: z.enum([
      'accrued_revenue',
      'accrued_expense',
      'prepaid_expense',
      'unearned_revenue',
      'depreciation',
      'supplies',
      'other',
    ]),
    description: z.string().trim().min(4, 'Uraian penyesuaian minimal 4 karakter').max(300),
    lines: z.array(journalLineSchema).min(2, 'Jurnal penyesuaian minimal 2 baris'),
  })
  .superRefine((data, ctx) => validateBalancedAccrualLines(data.lines, ctx));

export const correctingEntrySchema = z
  .object({
    entry_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal harus YYYY-MM-DD'),
    period_ym: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Periode harus YYYY-MM'),
    correction_type: z.enum(['reversal', 'error_correction']),
    origin_kind: z.enum(['general', 'adjusting']),
    origin_entry_id: uuidSchema,
    reason: z.string().trim().min(4, 'Alasan koreksi wajib diisi minimal 4 karakter').max(300),
    description: z.string().trim().min(4, 'Uraian koreksi minimal 4 karakter').max(300),
    lines: z.array(journalLineSchema).min(2, 'Jurnal koreksi minimal 2 baris'),
  })
  .superRefine((data, ctx) => validateBalancedAccrualLines(data.lines, ctx));

export const entryModeConfigSchema = z.object({
  auto_post_from_finance: z.boolean(),
  entry_mode: z.enum(['double', 'triple', 'fourple']),
});

export const deleteJournalEntrySchema = z.object({
  kind: z.enum(['general', 'adjusting', 'correcting']),
  entry_id: uuidSchema,
  reason: z.string().trim().max(240).optional().default(''),
});

export const paymentMethodSchema = z
  .object({
    id: uuidSchema.optional(),
    name: z.string().trim().min(2, 'Nama metode pembayaran minimal 2 karakter').max(120),
    method_type: z.enum(['bank_transfer', 'ewallet', 'qris', 'cash']),
    coa_id: uuidSchema,
    account_number: z.string().trim().max(80).optional().default(''),
    account_holder: z.string().trim().max(120).optional().default(''),
    qris_image_path: z.string().trim().max(255).optional().nullable(),
    qris_base64: z.string().optional().nullable(),
    clear_qris: z.boolean().optional().default(false),
    instructions: z.string().trim().max(400).optional().default(''),
    is_active: z.boolean().default(true),
    sort_order: z.coerce.number().int().min(0).max(32000).default(10),
  })
  .superRefine((val, ctx) => {
    if (
      (val.method_type === 'bank_transfer' || val.method_type === 'ewallet') &&
      !String(val.account_number || '').trim()
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['account_number'],
        message:
          val.method_type === 'bank_transfer'
            ? 'Nomor rekening bank wajib diisi.'
            : 'Nomor akun / HP e-wallet wajib diisi.',
      });
    }
    if (
      val.method_type === 'qris' &&
      !val.qris_base64 &&
      (!val.qris_image_path || val.clear_qris)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['qris_base64'],
        message: 'Gambar kode QRIS wajib diunggah untuk metode pembayaran QRIS.',
      });
    }
  });

export const togglePaymentMethodSchema = z.object({
  id: uuidSchema,
  is_active: z.boolean(),
});

export const deletePaymentMethodSchema = z.object({
  id: uuidSchema,
});
