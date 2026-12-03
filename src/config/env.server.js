import { z } from 'zod';

if (typeof window !== 'undefined') {
  throw new Error(
    'PELANGGARAN KEAMANAN KRITIS: src/config/env.server.js hanya boleh diimpor di lingkungan Server.'
  );
}

function normalizeBaseUrlInput(rawVal) {
  if (!rawVal || typeof rawVal !== 'string') {
    return 'http://localhost:3000';
  }
  const candidates = rawVal
    .split(',')
    .map((part) => part.trim().replace(/^['"]+|['"]+$/g, '').trim())
    .filter(Boolean);

  if (candidates.length === 0) {
    return 'http://localhost:3000';
  }

  if (process.env.NODE_ENV === 'production' && candidates.length > 1) {
    const httpsCandidate = candidates.find((u) => u.startsWith('https://'));
    if (httpsCandidate) return httpsCandidate;
  }

  return candidates[0];
}

const serverEnvSchema = z.object({
  SUPABASE_URL: z.string().trim().url('SUPABASE_URL wajib berupa URL valid'),
  SUPABASE_ANON_KEY: z.string().trim().min(16, 'SUPABASE_ANON_KEY wajib diisi'),
  SUPABASE_SERVICE_ROLE_KEY: z
    .string()
    .trim()
    .min(16, 'SUPABASE_SERVICE_ROLE_KEY wajib diisi'),
  ENCRYPTION_MASTER_KEY: z
    .string()
    .trim()
    .min(32, 'ENCRYPTION_MASTER_KEY minimal 32 karakter'),
  APP_SIGNING_SECRET: z
    .string()
    .trim()
    .min(32, 'APP_SIGNING_SECRET minimal 32 karakter'),
  APP_BASE_URL: z
    .preprocess(normalizeBaseUrlInput, z.string().url())
    .default('http://localhost:3000'),
  GAS_NOTIFY_WEBHOOK_URL: z.string().trim().url().optional().or(z.literal('')).default(''),
  GAS_RECAP_WEBHOOK_URL: z.string().trim().url().optional().or(z.literal('')).default(''),
  GAS_SHARED_SECRET: z.string().trim().min(16).optional().or(z.literal('')).default(''),
  RECAP_ENDPOINT_SECRET: z.string().trim().min(16).optional().or(z.literal('')).default(''),
});

let validatedEnv = null;

export function getServerEnv() {
  if (validatedEnv) return validatedEnv;

  const parsed = serverEnvSchema.safeParse({
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    ENCRYPTION_MASTER_KEY: process.env.ENCRYPTION_MASTER_KEY,
    APP_SIGNING_SECRET: process.env.APP_SIGNING_SECRET,
    APP_BASE_URL: process.env.APP_BASE_URL,
    GAS_NOTIFY_WEBHOOK_URL: process.env.GAS_NOTIFY_WEBHOOK_URL ?? '',
    GAS_RECAP_WEBHOOK_URL: process.env.GAS_RECAP_WEBHOOK_URL ?? '',
    GAS_SHARED_SECRET: process.env.GAS_SHARED_SECRET ?? '',
    RECAP_ENDPOINT_SECRET: process.env.RECAP_ENDPOINT_SECRET ?? '',
  });

  if (!parsed.success) {
    const fields = parsed.error.issues.map((i) => i.path.join('.')).join(', ');
    throw new Error(`Konfigurasi variabel lingkungan server tidak valid pada: ${fields}`);
  }

  validatedEnv = Object.freeze(parsed.data);
  return validatedEnv;
}
