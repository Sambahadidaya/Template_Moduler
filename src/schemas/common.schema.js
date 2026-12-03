import { z } from 'zod';

export const uuidSchema = z.string().uuid('Format ID tidak valid');

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, 'Username minimal 3 karakter')
  .max(32, 'Username maksimal 32 karakter')
  .regex(/^[a-z0-9_.-]+$/, 'Username hanya boleh huruf kecil, angka, titik, strip, atau underscore');

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Format alamat email tidak valid')
  .max(160, 'Email maksimal 160 karakter');

// Sesuai tipe SQL NUMERIC(18,2)
export const numericAmountSchema = z
  .union([z.string(), z.number()])
  .transform((val) => Number(val))
  .refine((val) => Number.isFinite(val) && val >= 0 && val <= 999999999999999, {
    message: 'Nominal uang harus berupa angka positif yang valid',
  })
  .transform((val) => val.toFixed(2));

// Sesuai tipe SQL SMALLINT (INT2: 1 s/d 32767)
export const qtyInt2Schema = z
  .union([z.string(), z.number()])
  .transform((val) => Math.trunc(Number(val)))
  .refine((val) => Number.isInteger(val) && val >= 1 && val <= 32767, {
    message: 'Kuantitas (qty) harus bilangan bulat antara 1 hingga 32.767',
  });

// Skema Login Dual-Mode: Switch Email <-> Username (Data tetap dari Supabase Auth)
export const loginCredentialsSchema = z
  .object({
    identifierType: z.enum(['email', 'username']),
    identifier: z.string().trim().min(3, 'Masukkan email atau username Anda').max(160),
    password: z.string().min(6, 'Kata sandi minimal 6 karakter').max(128),
  })
  .superRefine((data, ctx) => {
    if (data.identifierType === 'email') {
      const check = emailSchema.safeParse(data.identifier);
      if (!check.success) {
        ctx.addIssue({
          code: 'custom',
          path: ['identifier'],
          message: 'Masukkan format alamat email yang benar',
        });
      }
    } else {
      const check = usernameSchema.safeParse(data.identifier);
      if (!check.success) {
        ctx.addIssue({
          code: 'custom',
          path: ['identifier'],
          message: 'Username hanya boleh huruf, angka, titik, strip, atau underscore (3-32 karakter)',
        });
      }
    }
  });
