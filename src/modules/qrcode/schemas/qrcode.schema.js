import { z } from 'zod';
import { themeTokens } from '@core/theme/theme';
import { uuidSchema } from '@/schemas/common.schema';

const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9A-Fa-f]{6}$/, 'Format warna harus hex 6 karakter (mis. #09090B)');

export const QR_SUPPORTED_FONTS = [
  'poppins',
  'lato',
  'roboto',
  'akzidenz',
  'montserrat',
  'playfair',
  'merriweather',
  'helvetica',
  'times',
  'courier',
];

export const createQrcodeSchema = z.object({
  qr_code_no: z.coerce
    .number({ invalid_type_error: 'Kolom No harus berupa angka.' })
    .int('Kolom No harus bilangan bulat.')
    .min(1, 'Nomor minimal 1.')
    .max(32767, 'Nomor maksimal 32767 (INT2).'),
  qr_name: z
    .string()
    .trim()
    .min(2, 'Nama QR minimal 2 karakter.')
    .max(160, 'Nama QR maksimal 160 karakter.'),
  qr_content: z
    .string()
    .trim()
    .min(1, 'Isi QR wajib diisi.')
    .max(2000, 'Isi QR maksimal 2000 karakter.'),
});

export const deleteQrcodeSchema = z.object({
  id: uuidSchema,
});

export const qrDesignTemplateSchema = z.object({
  id: uuidSchema.optional(),
  name: z
    .string()
    .trim()
    .min(2, 'Nama template QR minimal 2 karakter.')
    .max(100, 'Nama template QR maksimal 100 karakter.'),
  is_default: z.boolean().default(false),
  fg_color: hexColorSchema.default(themeTokens.light.textPrimary),
  eye_color: hexColorSchema.nullable().optional().default(null),
  bg_color: hexColorSchema.default(themeTokens.light.surface),
  bg_transparent: z.boolean().default(false),
  dot_style: z
    .enum(['square', 'dots', 'rounded', 'star', 'diamond', 'classy'])
    .default('square'),
  eye_style: z.enum(['square', 'rounded', 'circle']).default('square'),
  error_correction: z.enum(['L', 'M', 'Q', 'H']).default('M'),
  quiet_zone: z.coerce.number().int().min(0).max(8).default(2),
  qr_size_px: z.coerce.number().int().min(200).max(1024).default(480),
  frame_shape: z.enum(['square', 'circle', 'custom']).default('square'),
  border_radius_px: z.coerce.number().int().min(0).max(200).default(0),
  frame_padding_px: z.coerce.number().int().min(0).max(64).default(16),
  frame_border_width: z.coerce.number().int().min(0).max(12).default(0),
  frame_border_color: hexColorSchema.default(themeTokens.light.borderSubtle),
  use_logo: z.boolean().default(false),
  logo_data_webp: z.string().max(1_600_000).nullable().optional().default(null),
  logo_raw_base64: z.string().max(3_000_000).nullable().optional(),
  clear_logo: z.boolean().optional().default(false),
  logo_size_percent: z.coerce.number().int().min(10).max(32).default(22),
  logo_shape: z.enum(['square', 'rounded', 'circle', 'custom']).default('rounded'),
  logo_border_radius_px: z.coerce.number().int().min(0).max(100).default(12),
  logo_bg_padding: z.boolean().default(true),
  show_text: z.boolean().default(false),
  text_mode: z.enum(['static', 'dynamic']).default('dynamic'),
  static_text: z.string().trim().max(160).default(''),
  dynamic_template: z.string().trim().max(160).default('{{qr_name}}'),
  text_position: z.enum(['bottom', 'top']).default('bottom'),
  text_align: z.enum(['left', 'center', 'right']).default('center'),
  text_offset_x: z.coerce.number().int().min(-120).max(120).default(0),
  text_offset_y: z.coerce.number().int().min(-40).max(60).default(8),
  font_family: z.enum(QR_SUPPORTED_FONTS).default('poppins'),
  font_size: z.coerce.number().int().min(8).max(48).default(16),
  font_bold: z.boolean().default(true),
  font_italic: z.boolean().default(false),
  font_underline: z.boolean().default(false),
  text_color: hexColorSchema.default(themeTokens.light.textPrimary),
  letter_spacing: z.coerce.number().int().min(-2).max(16).default(0),
});

export const deleteQrDesignTemplateSchema = z.object({
  id: uuidSchema,
});

export const setDefaultQrDesignTemplateSchema = z.object({
  id: uuidSchema,
});
