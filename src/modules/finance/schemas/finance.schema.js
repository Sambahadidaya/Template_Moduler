import { z } from 'zod';
import {
  numericAmountSchema,
  qtyInt2Schema,
  uuidSchema,
} from '@/schemas/common.schema';

export const financeTransactionInputSchema = z.object({
  idempotency_key: z.string().trim().min(8).max(64),
  direction: z.enum(['in', 'out']),
  qty: qtyInt2Schema.default(1),
  unit_amount: numericAmountSchema,
  payment_coa_id: uuidSchema,
  counterpart_coa_id: uuidSchema,
  payer_or_payee: z.string().trim().min(2, 'Nama pembayar/penerima wajib diisi').max(120),
  reference_title: z.string().trim().min(3, 'Keperluan transaksi wajib diisi').max(160),
  notes: z.string().trim().max(500).optional().default(''),
});

export const verifyPaymentDecisionSchema = z.object({
  submission_id: uuidSchema,
  idempotency_key: z.string().trim().min(8).max(64),
  decision: z.enum(['valid', 'rejected']),
  notes: z.string().trim().max(300).optional().default(''),
});

export const printDocumentRequestSchema = z.object({
  transaction_id: uuidSchema,
  document_type: z.enum(['kwitansi', 'invoice']).default('kwitansi'),
});

export const previewDeleteImpactSchema = z.object({
  kind: z.enum([
    'finance_transaction',
    'journal_entry',
    'adjusting_entry',
    'correcting_entry',
    'form_submission',
    'dynamic_form',
  ]),
  id: uuidSchema,
});

export const deleteFinanceTransactionSchema = z.object({
  transaction_id: uuidSchema,
  reason: z.string().trim().max(240).optional().default(''),
});
