import { z } from 'zod';

const routeItemSchema = z.object({
  path: z.string().startsWith('/'),
  label: z.string().min(2).max(60),
  icon: z.string().min(2).max(40),
  requiresApprovalCap: z.boolean().optional().default(false),
});

const moduleManifestSchema = z.object({
  id: z.enum(['finance', 'accounting', 'form', 'qrcode', 'ai', 'setting']),
  name: z.string().min(2).max(60),
  shortDescription: z.string().min(4).max(200),
  basePath: z.string().startsWith('/'),
  icon: z.string().min(2).max(40),
  order: z.number().int().min(1).max(99),
  routes: z.array(routeItemSchema).min(1),
});

/**
 * Kontrak standar manifest untuk setiap modul bisnis terisolasi di src/modules/<nama>/manifest.js.
 */
export function defineModuleManifest(rawManifest) {
  return Object.freeze(moduleManifestSchema.parse(rawManifest));
}
