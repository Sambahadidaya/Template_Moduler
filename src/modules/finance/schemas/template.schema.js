import { z } from 'zod';
import { themeTokens } from '@core/theme/theme';
import { uuidSchema } from '@/schemas/common.schema';

const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9A-Fa-f]{6}$/, 'Format warna harus hex 6 karakter');

export const SUPPORTED_TEMPLATE_FONTS = [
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

export const canvasElementSchema = z.object({
  id: z.string().min(1).max(48),
  type: z.enum(['text', 'binding', 'image', 'qr', 'barcode']),
  label: z.string().min(1).max(80),
  x: z.number().min(0).max(400),
  y: z.number().min(0).max(580),
  fontSize: z.number().int().min(8).max(48).default(11),
  fontFamily: z.enum(SUPPORTED_TEMPLATE_FONTS).default('poppins'),
  bold: z.boolean().default(false),
  italic: z.boolean().default(false),
  underline: z.boolean().default(false),
  align: z.enum(['left', 'center', 'right']).default('left'),
  muted: z.boolean().default(false),
  color: hexColorSchema.optional().nullable(),
  bindingKey: z.string().max(60).optional(),
  text: z.string().max(240).optional(),
  // Properti QR Code fleksibel
  sizeMm: z.number().int().min(14).max(90).optional(),
  qrMode: z.enum(['hmac', 'custom', 'dynamic']).optional().default('hmac'),
  qrContent: z.string().max(500).optional(),
  qrTemplateId: uuidSchema.nullable().optional(),
  // Properti Barcode (Code128)
  barcodeMode: z.enum(['binding', 'custom']).optional().default('binding'),
  barcodeContent: z.string().max(120).optional(),
  showValue: z.boolean().optional().default(true),
  // Properti Gambar & Barcode (dimensi)
  widthMm: z.number().int().min(10).max(380).optional(),
  heightMm: z.number().int().min(8).max(380).optional(),
  opacity: z.coerce.number().int().min(10).max(100).optional().default(100),
  imageDataUrl: z.string().max(1_500_000).optional().nullable(),
});

export const printTemplatePayloadSchema = z.object({
  id: uuidSchema.optional(),
  template_type: z.enum(['kwitansi', 'invoice']),
  name: z.string().trim().min(3, 'Nama template minimal 3 karakter').max(100),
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
  layout_json: z.array(canvasElementSchema).min(1).max(40),
});
