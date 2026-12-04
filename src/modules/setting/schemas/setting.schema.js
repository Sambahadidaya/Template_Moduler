import { z } from 'zod';
import { themeTokens } from '@core/theme/theme';
import { emailSchema, usernameSchema, uuidSchema } from '@/schemas/common.schema';

const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9A-Fa-f]{6}$/, 'Format warna harus hex 6 karakter');

export const pageAclItemSchema = z.object({
  module_id: z.enum(['finance', 'accounting', 'form', 'qrcode', 'ai', 'setting']),
  page_path: z.string().min(2).max(120).startsWith('/'),
  can_read: z.boolean().default(true),
  can_write: z.boolean().default(false),
  can_edit: z.boolean().default(false),
  can_delete: z.boolean().default(false),
  can_approve: z.boolean().default(false),
});

export const createAdminAccountSchema = z.object({
  full_name: z.string().trim().min(3, 'Nama lengkap minimal 3 karakter').max(120),
  username: usernameSchema,
  email: emailSchema,
  password: z
    .string()
    .min(8, 'Kata sandi minimal 8 karakter')
    .max(128, 'Kata sandi terlalu panjang'),
  role_name: z
    .string()
    .trim()
    .min(2, 'Nama role admin minimal 2 karakter')
    .max(60, 'Nama role admin maksimal 60 karakter')
    .default('Admin'),
  is_superadmin: z.boolean().default(false),
  page_acl: z.array(pageAclItemSchema).default([]),
});

export const updateAdminAccessSchema = z.object({
  admin_id: uuidSchema,
  role_name: z
    .string()
    .trim()
    .min(2, 'Nama role admin minimal 2 karakter')
    .max(60, 'Nama role admin maksimal 60 karakter')
    .optional(),
  is_superadmin: z.boolean(),
  is_active: z.boolean().default(true),
  page_acl: z.array(pageAclItemSchema).default([]),
});

export const deleteAdminAccountSchema = z.object({
  admin_id: uuidSchema,
});

export const moduleAndEntryConfigSchema = z.object({
  finance_enabled: z.boolean().default(true),
  accounting_enabled: z.boolean().default(true),
  form_enabled: z.boolean().default(true),
  qrcode_enabled: z.boolean().default(true),
  ai_enabled: z.boolean().default(true),
  auto_post_from_finance: z.boolean().default(true),
  entry_mode: z.enum(['double', 'triple', 'fourple']).default('double'),
});

export const canvasElementSchema = z.object({
  id: z.string().min(1).max(40),
  type: z.enum(['text', 'binding', 'qr']),
  label: z.string().min(1).max(80),
  x: z.number().min(0).max(400),
  y: z.number().min(0).max(580),
  fontSize: z.number().int().min(8).max(36).default(11),
  fontFamily: z.enum(['helvetica', 'times', 'courier']).default('helvetica'),
  bold: z.boolean().default(false),
  italic: z.boolean().default(false),
  underline: z.boolean().default(false),
  align: z.enum(['left', 'center', 'right']).default('left'),
  muted: z.boolean().default(false),
  color: hexColorSchema.optional().nullable(),
  bindingKey: z.string().max(60).optional(),
  text: z.string().max(180).optional(),
  sizeMm: z.number().int().min(16).max(60).optional(),
});

export const printTemplatePayloadSchema = z.object({
  id: uuidSchema.optional(),
  template_type: z.enum(['kwitansi', 'invoice']),
  name: z.string().trim().min(3).max(100),
  paper_width_mm: z.number().int().min(58).max(420).default(210),
  paper_height_mm: z.number().int().min(58).max(594).default(148),
  bg_color: hexColorSchema.default(themeTokens.light.surface),
  text_color: hexColorSchema.default(themeTokens.light.textPrimary),
  bg_fit: z.enum(['cover', 'contain', 'stretch']).default('cover'),
  bg_rotation: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).default(0),
  bg_scale: z.number().int().min(50).max(300).default(100),
  bg_opacity: z.coerce.number().int().min(0).max(100).default(100),
  bg_overlay_dim: z.coerce.number().int().min(0).max(85).default(0),
  bg_storage_path: z.string().max(255).nullable().optional(),
  bg_data_webp: z.string().max(2_800_000).nullable().optional(),
  bg_raw_base64: z.string().max(4_000_000).nullable().optional(),
  clear_background: z.boolean().optional().default(false),
  is_default: z.boolean().default(true),
  layout_json: z.array(canvasElementSchema).min(1).max(30),
});

export const resetSequenceCounterSchema = z.object({
  seq_key: z.enum([
    'transaction',
    'receipt',
    'invoice',
    'journal',
    'adjusting',
    'correcting',
    'submission',
    'coa',
  ]),
  next_value: z.coerce.number().int().min(1, 'Nilai awal sequence minimal 1').max(999999999),
  custom_prefix: z
    .string()
    .trim()
    .min(1)
    .max(10)
    .regex(/^[A-Za-z0-9]+$/, 'Prefix hanya boleh huruf dan angka')
    .optional(),
  pad_length: z.coerce.number().int().min(3).max(10).optional(),
});

export const auditRetentionSettingsSchema = z.object({
  auto_purge_enabled: z.boolean().default(false),
  schedule_mode: z.enum(['daily_12', 'weekly', 'custom_days']).default('weekly'),
  custom_interval_days: z.coerce.number().int().min(1).max(365).default(7),
  retention_days: z.coerce.number().int().min(0).max(365).default(30),
  purge_hour_wib: z.coerce.number().int().min(0).max(23).default(12),
});

export const purgeAuditLogsSchema = z.object({
  mode: z.enum(['selected', 'older_than_days', 'format_all']),
  ids: z.array(z.coerce.number().int().positive()).max(500).optional(),
  older_than_days: z.coerce.number().int().min(1).max(365).optional(),
});

export const notificationSettingsSchema = z.object({
  realtime_enabled: z.boolean().default(false),
  recap_enabled: z.boolean().default(false),
  recipient_emails: z
    .array(emailSchema)
    .max(20, 'Maksimal 20 alamat Gmail penerima')
    .default([]),
  trigger_form_ids: z.array(uuidSchema).default([]),
  notify_all_forms: z.boolean().default(true),
  subject_template: z
    .string()
    .trim()
    .min(3)
    .max(160)
    .default('[Notifikasi Formulir] Pendaftaran Baru: {{form_title}}'),
  body_template: z
    .string()
    .trim()
    .min(5)
    .max(2000)
    .default(
      'Halo Admin,\n\nTerdapat pengisian formulir baru:\n- Formulir: {{form_title}}\n- No. Registrasi: {{submission_number}}\n- Nama Responden: {{respondent_name}}\n- Email: {{respondent_email}}\n- Nominal: {{amount}}\n\nSilakan periksa Antrean Verifikasi pada dashboard.'
    ),
  recap_range_mode: z.enum(['weekly', 'monthly', 'custom_days']).default('weekly'),
  recap_custom_days: z.coerce.number().int().min(1).max(365).default(7),
  gas_notify_webhook_override: z.string().trim().url().optional().or(z.literal('')).default(''),
  gas_recap_webhook_override: z.string().trim().url().optional().or(z.literal('')).default(''),
});
