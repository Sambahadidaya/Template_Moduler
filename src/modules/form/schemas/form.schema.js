import { z } from 'zod';
import {
  emailSchema,
  numericAmountSchema,
  qtyInt2Schema,
  uuidSchema,
} from '@/schemas/common.schema';
import { toScaledCentsBigInt } from '@/lib/currency';

const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9A-Fa-f]{6}$/, 'Format warna harus HEX 6 digit (contoh: #1D4ED8)');

export const SUPPORTED_FIELD_TYPES = [
  'text',
  'textarea',
  'number',
  'email',
  'date',
  'radio',
  'checkbox',
  'select',
  'linear_scale',
  'members',
  'section',
];

export const memberSubFieldSchema = z.object({
  key: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .regex(/^[a-z0-9_]+$/, 'Key sub-input hanya huruf kecil, angka, atau underscore'),
  label: z.string().trim().min(1, 'Label sub-input anggota wajib diisi').max(80),
  type: z.enum(['text', 'number', 'email', 'select']).default('text'),
  is_required: z.boolean().default(true),
  options: z.array(z.string().trim().min(1).max(80)).default([]),
});

export const dynamicFieldConfigSchema = z
  .object({
    // Konfigurasi khusus members (repeater)
    min_members: z.coerce.number().int().min(0).max(100).optional(),
    max_members: z.coerce.number().int().min(1).max(100).optional(),
    sub_fields: z.array(memberSubFieldSchema).max(12).optional(),
    // Konfigurasi khusus linear_scale
    min_scale: z.coerce.number().int().min(0).max(1).optional(),
    max_scale: z.coerce.number().int().min(2).max(10).optional(),
    min_label: z.string().trim().max(80).optional(),
    max_label: z.string().trim().max(80).optional(),
  })
  .default({});

export const formPageThemeSchema = z
  .object({
    base_mode: z.enum(['default', 'solid', 'gradient', 'image']).default('default'),
    solid_color: hexColorSchema.optional().nullable().default('#E4E4E7'),
    gradient_colors: z.array(hexColorSchema).min(2).max(3).optional().default(['#18181B', '#3F3F46']),
    gradient_angle: z.coerce.number().int().min(0).max(360).default(135),
    bg_image_path: z.string().trim().max(255).optional().nullable().default(null),
    bg_image_opacity: z.coerce.number().min(0.05).max(1).default(0.45),
    bg_overlay_opacity: z.coerce.number().min(0).max(0.85).default(0.25),
    // Kombinasi elemen dekoratif (bisa diaktifkan bersamaan)
    enable_blobs: z.boolean().default(false),
    blob_count: z.coerce.number().int().min(2).max(4).default(3),
    blob_opacity: z.coerce.number().min(0.05).max(0.6).default(0.18),
    blob_colors: z.array(hexColorSchema).max(3).optional().default([]),
    enable_pattern: z.boolean().default(false),
    pattern_type: z
      .enum(['grid', 'lines_horizontal', 'lines_diagonal', 'dots'])
      .default('grid'),
    pattern_size: z.coerce.number().int().min(16).max(64).default(28),
    pattern_opacity: z.coerce.number().min(0.04).max(0.45).default(0.12),
  })
  .default({});

export const saveGlobalFormThemeSchema = z.object({
  theme_json: formPageThemeSchema.default({}),
  bg_image_path: z.string().trim().max(255).optional().nullable(),
  bg_image_base64: z.string().optional().nullable(),
  clear_bg_image: z.boolean().optional().default(false),
});

export const formFieldDefinitionSchema = z
  .object({
    field_key: z
      .string()
      .trim()
      .toLowerCase()
      .min(2)
      .max(48)
      .regex(/^[a-z0-9_]+$/),
    label: z.string().trim().min(1, 'Judul pertanyaan/bagian wajib diisi').max(200),
    description: z.string().trim().max(500).optional().default(''),
    placeholder: z.string().trim().max(160).optional().default(''),
    field_type: z.enum([
      'text',
      'textarea',
      'number',
      'email',
      'date',
      'radio',
      'checkbox',
      'select',
      'linear_scale',
      'members',
      'section',
    ]),
    options: z.array(z.string().trim().min(1).max(120)).default([]),
    config: dynamicFieldConfigSchema.optional().default({}),
    is_required: z.boolean().default(true),
    sort_order: z.number().int().min(0).max(32000).default(0),
  })
  .superRefine((fld, ctx) => {
    if (fld.field_type === 'members') {
      const subFields = fld.config?.sub_fields || [];
      if (!Array.isArray(subFields) || subFields.length === 0) {
        ctx.addIssue({
          code: 'custom',
          message: `Pertanyaan anggota "${fld.label}" wajib memiliki minimal 1 kolom sub-input.`,
        });
      }
      const minM = Number(fld.config?.min_members ?? 1);
      const maxM = Number(fld.config?.max_members ?? 5);
      if (minM > maxM) {
        ctx.addIssue({
          code: 'custom',
          message: `Batas minimal anggota pada "${fld.label}" tidak boleh melebihi batas maksimal.`,
        });
      }
    }

    if (
      (fld.field_type === 'radio' ||
        fld.field_type === 'checkbox' ||
        fld.field_type === 'select') &&
      (!Array.isArray(fld.options) || fld.options.length === 0)
    ) {
      ctx.addIssue({
        code: 'custom',
        message: `Pertanyaan pilihan "${fld.label}" wajib memiliki minimal 1 opsi jawaban.`,
      });
    }

    if (fld.field_type === 'linear_scale') {
      const minS = Number(fld.config?.min_scale ?? 1);
      const maxS = Number(fld.config?.max_scale ?? 5);
      if (minS >= maxS) {
        ctx.addIssue({
          code: 'custom',
          message: `Skala linier "${fld.label}" harus memiliki nilai maksimum lebih besar dari minimum.`,
        });
      }
    }
  });

export const saveDynamicFormSchema = z
  .object({
    id: uuidSchema.optional(),
    form_type: z.enum(['payment', 'standard']).default('payment'),
    title: z.string().trim().min(4, 'Judul formulir minimal 4 karakter').max(160),
    custom_slug: z
      .string()
      .trim()
      .toLowerCase()
      .max(64)
      .optional()
      .nullable()
      .transform((v) => {
        if (!v) return null;
        const cleaned = v
          .replace(/[^a-z0-9-]/g, '-')
          .replace(/-+/g, '-')
          .replace(/^-|-$/g, '');
        return cleaned.length > 0 ? cleaned : null;
      })
      .refine((v) => v === null || (v.length >= 3 && /^[a-z0-9-]{3,64}$/.test(v)), {
        message: 'Custom Slug URL minimal 3 karakter (huruf kecil, angka, atau tanda hubung).',
      }),
    description_md: z.string().max(4000).default(''),
    header_image_path: z.string().trim().max(255).optional().nullable(),
    header_image_base64: z.string().optional().nullable(),
    clear_header_image: z.boolean().optional().default(false),
    bg_image_base64: z.string().optional().nullable(),
    clear_bg_image: z.boolean().optional().default(false),
    page_theme_json: formPageThemeSchema.optional().default({}),
    unit_amount: numericAmountSchema.default('0.00'),
    enable_qty: z.boolean().default(false),
    allow_variable_qty: z.boolean().optional().default(false),
    max_qty: qtyInt2Schema.default(1),
    require_payment_proof: z.boolean().default(true),
    discount_type: z.enum(['none', 'percentage', 'fixed']).default('none'),
    discount_value: numericAmountSchema.default('0.00'),
    discount_mode: z.enum(['accounting', 'marketing_only']).default('accounting'),
    discount_coa_id: uuidSchema.optional().nullable(),
    compare_at_amount: numericAmountSchema.optional().nullable(),
    revenue_coa_id: uuidSchema.optional().nullable(),
    allowed_payment_method_ids: z.array(uuidSchema).default([]),
    allowed_payment_coa_ids: z.array(uuidSchema).default([]),
    is_published: z.boolean().default(true),
    fields: z.array(formFieldDefinitionSchema).min(1, 'Tambahkan minimal 1 pertanyaan'),
  })
  .superRefine((data, ctx) => {
    const hasQuestion = data.fields.some((f) => f.field_type !== 'section');
    if (!hasQuestion) {
      ctx.addIssue({
        code: 'custom',
        path: ['fields'],
        message: 'Formulir wajib memiliki minimal 1 pertanyaan aktif selain pemisah bagian (section).',
      });
    }

    if (data.form_type === 'standard') {
      return;
    }

    if (!data.revenue_coa_id) {
      ctx.addIssue({
        code: 'custom',
        path: ['revenue_coa_id'],
        message: 'Pilih Akun Pendapatan (COA Kredit) untuk formulir pembayaran.',
      });
    }

    if (
      data.allowed_payment_method_ids.length === 0 &&
      data.allowed_payment_coa_ids.length === 0
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['allowed_payment_method_ids'],
        message: 'Pilih minimal 1 metode pembayaran yang diizinkan.',
      });
    }

    const discCents = toScaledCentsBigInt(data.discount_value || 0);
    if (data.discount_type === 'percentage' && discCents > 10000n) {
      ctx.addIssue({
        code: 'custom',
        path: ['discount_value'],
        message: 'Persentase diskon tidak boleh melebihi 100%.',
      });
    }

    if (
      data.discount_type !== 'none' &&
      discCents > 0n &&
      data.discount_mode === 'accounting' &&
      !data.discount_coa_id
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['discount_coa_id'],
        message: 'Pilih Akun COA Potongan / Diskon agar jurnal akuntansi otomatis tercatat seimbang.',
      });
    }
  });

export const toggleDynamicFormStatusSchema = z.object({
  form_id: uuidSchema,
  is_published: z.boolean(),
});

export const deleteDynamicFormSchema = z.object({
  form_id: uuidSchema,
  reason: z.string().trim().max(240).optional().default(''),
});

export const publicFormSubmissionSchema = z.object({
  form_id: uuidSchema,
  respondent_name: z.string().trim().min(2, 'Nama lengkap wajib diisi').max(120),
  respondent_email: emailSchema.optional().or(z.literal('')),
  payment_method_id: uuidSchema.optional().nullable(),
  payment_coa_id: uuidSchema.optional().nullable(),
  qty: qtyInt2Schema.default(1),
  answers: z.record(z.string(), z.any()).default({}),
  proof_base64: z.string().optional().default(''),
});

export const deleteFormSubmissionSchema = z.object({
  submission_id: uuidSchema,
  reason: z.string().trim().max(240).optional().default(''),
});

/**
 * Memecah daftar field menjadi halaman/bagian berdasarkan field bertipe 'section'.
 */
export function splitFieldsIntoSections(fields = []) {
  const sections = [];
  let current = {
    key: 'section_initial',
    title: '',
    description: '',
    fields: [],
  };

  for (const fld of fields) {
    if (fld.field_type === 'section') {
      if (current.fields.length > 0 || current.title) {
        sections.push(current);
      }
      current = {
        key: fld.field_key,
        title: fld.label || 'Bagian Berikutnya',
        description: fld.description || fld.placeholder || '',
        fields: [],
      };
    } else {
      current.fields.push(fld);
    }
  }

  if (current.fields.length > 0 || sections.length === 0) {
    sections.push(current);
  }

  return sections;
}

/**
 * Memvalidasi jawaban dinamis terhadap konfigurasi setiap tipe field.
 */
export function validateDynamicAnswers(formFields = [], answers = {}) {
  for (const fld of formFields) {
    if (fld.field_type === 'section') continue;

    const rawVal = answers?.[fld.field_key];
    const cfg = fld.config_json || fld.config || {};

    if (fld.field_type === 'members') {
      const minMembers = fld.is_required
        ? Math.max(1, Number(cfg.min_members ?? 1))
        : Number(cfg.min_members ?? 0);
      const maxMembers = Math.max(minMembers, Number(cfg.max_members ?? 10));
      const subFields = Array.isArray(cfg.sub_fields) ? cfg.sub_fields : [];

      const list = Array.isArray(rawVal) ? rawVal : [];

      if (list.length < minMembers) {
        return {
          valid: false,
          error: `Bagian "${fld.label || fld.field_key}" memerlukan minimal ${minMembers} anggota.`,
        };
      }

      if (list.length > maxMembers) {
        return {
          valid: false,
          error: `Bagian "${fld.label || fld.field_key}" melebihi batas maksimal ${maxMembers} anggota.`,
        };
      }

      for (let idx = 0; idx < list.length; idx += 1) {
        const memberObj = list[idx];
        if (!memberObj || typeof memberObj !== 'object') {
          return { valid: false, error: `Format data anggota #${idx + 1} tidak valid.` };
        }

        for (const sf of subFields) {
          const val = String(memberObj[sf.key] ?? '').trim();
          if (sf.is_required && !val) {
            return {
              valid: false,
              error: `Kolom "${sf.label}" pada Anggota #${idx + 1} wajib diisi.`,
            };
          }
          if (val.length > 160) {
            return {
              valid: false,
              error: `Isian "${sf.label}" pada Anggota #${idx + 1} terlalu panjang (maks. 160 karakter).`,
            };
          }
        }
      }
      continue;
    }

    if (fld.field_type === 'checkbox') {
      const arr = Array.isArray(rawVal) ? rawVal.filter((v) => String(v || '').trim()) : [];
      if (fld.is_required && arr.length === 0) {
        return {
          valid: false,
          error: `Pertanyaan "${fld.label}" wajib dipilih minimal satu opsi.`,
        };
      }
      continue;
    }

    if (fld.field_type === 'linear_scale') {
      const minS = Number(cfg.min_scale ?? 1);
      const maxS = Number(cfg.max_scale ?? 5);
      if (rawVal === undefined || rawVal === null || String(rawVal).trim() === '') {
        if (fld.is_required) {
          return {
            valid: false,
            error: `Skala penilaian "${fld.label}" wajib dipilih.`,
          };
        }
        continue;
      }
      const numVal = Number(rawVal);
      if (!Number.isInteger(numVal) || numVal < minS || numVal > maxS) {
        return {
          valid: false,
          error: `Nilai skala pada "${fld.label}" harus di antara ${minS} hingga ${maxS}.`,
        };
      }
      continue;
    }

    const strVal = String(rawVal ?? '').trim();
    if (fld.is_required && !strVal) {
      return {
        valid: false,
        error: `Pertanyaan "${fld.label}" wajib diisi.`,
      };
    }

    if (strVal && fld.field_type === 'email') {
      const mailOk = emailSchema.safeParse(strVal);
      if (!mailOk.success) {
        return {
          valid: false,
          error: `Format email pada "${fld.label}" tidak valid.`,
        };
      }
    }

    if (strVal && fld.field_type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(strVal)) {
      return {
        valid: false,
        error: `Format tanggal pada "${fld.label}" tidak valid.`,
      };
    }
  }

  return { valid: true };
}
