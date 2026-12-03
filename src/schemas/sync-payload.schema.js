import { z } from 'zod';

const tableChangesSchema = z.object({
  created: z.array(z.record(z.string(), z.any())).default([]),
  updated: z.array(z.record(z.string(), z.any())).default([]),
  deleted: z.array(z.string()).default([]),
});

export const pullSyncRequestSchema = z.object({
  lastPulledAt: z.number().int().nullable().default(null),
  schemaVersion: z.number().int().min(1).default(1),
});

export const pushSyncRequestSchema = z.object({
  lastPulledAt: z.number().int().nullable().default(null),
  changes: z.object({
    finance_transactions: tableChangesSchema.optional(),
    journal_entries: tableChangesSchema.optional(),
    coa_accounts: tableChangesSchema.optional(),
    dynamic_forms: tableChangesSchema.optional(),
    form_submissions: tableChangesSchema.optional(),
    print_templates: tableChangesSchema.optional(),
  }),
});
