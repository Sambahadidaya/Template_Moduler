import { fromScaledCentsToNumericString, toScaledCentsBigInt } from '@/lib/currency';
import { toIsoDateOnly } from '@/lib/date';

/**
 * Mesin Strategi Akuntansi Multi-Entry (Double, Triple, Fourple-Entry).
 * Menghasilkan susunan baris jurnal yang seimbang secara matematis.
 */
export function buildAutomatedJournalPayload({
  transaction,
  entryMode = 'double',
  budgetCoaId = '11111111-1111-4111-8111-000000006101',
  budgetContraCoaId = '11111111-1111-4111-8111-000000006102',
  proofSha256 = null,
}) {
  const netCents = toScaledCentsBigInt(transaction.amount);
  const discountCents = transaction.discount_coa_id
    ? toScaledCentsBigInt(transaction.discount_amount || 0)
    : 0n;
  const grossCents = netCents + (discountCents > 0n ? discountCents : 0n);

  const amountStr = fromScaledCentsToNumericString(netCents);
  const discountStr = fromScaledCentsToNumericString(discountCents);
  const grossStr = fromScaledCentsToNumericString(grossCents);
  const isCashIn = transaction.direction === 'in';

  const debitCoaId = isCashIn ? transaction.payment_coa_id : transaction.counterpart_coa_id;
  const creditCoaId = isCashIn ? transaction.counterpart_coa_id : transaction.payment_coa_id;

  const lines = [];
  let lineNo = 1;

  if (isCashIn && discountCents > 0n && transaction.discount_coa_id) {
    if (netCents > 0n) {
      lines.push({
        line_no: lineNo++,
        coa_id: debitCoaId,
        debit: amountStr,
        credit: '0.00',
        dimension: 'accrual',
        memo: 'Penerimaan kas/bank terverifikasi',
      });
    }
    lines.push({
      line_no: lineNo++,
      coa_id: transaction.discount_coa_id,
      debit: discountStr,
      credit: '0.00',
      dimension: 'accrual',
      memo: `Potongan / Diskon: ${transaction.reference_title || 'Transaksi'}`,
    });
    lines.push({
      line_no: lineNo++,
      coa_id: creditCoaId,
      debit: '0.00',
      credit: grossStr,
      dimension: 'accrual',
      memo: transaction.reference_title || 'Transaksi Keuangan',
    });
  } else {
    lines.push(
      {
        line_no: lineNo++,
        coa_id: debitCoaId,
        debit: amountStr,
        credit: '0.00',
        dimension: 'accrual',
        memo: isCashIn ? 'Penerimaan kas/bank terverifikasi' : 'Beban pengeluaran operasional',
      },
      {
        line_no: lineNo++,
        coa_id: creditCoaId,
        debit: '0.00',
        credit: amountStr,
        dimension: 'accrual',
        memo: transaction.reference_title || 'Transaksi Keuangan',
      }
    );
  }

  if (entryMode === 'triple') {
    const hashValue = proofSha256 || 'TANPA_BUKTI_TRANSFER';
    lines.push({
      line_no: lineNo++,
      coa_id: transaction.payment_coa_id,
      debit: '0.00',
      credit: '0.00',
      dimension: 'audit',
      memo: `SHA256:${hashValue.slice(0, 48)}`,
    });
  }

  if (entryMode === 'fourple' && netCents > 0n && budgetCoaId && budgetContraCoaId) {
    lines.push(
      {
        line_no: lineNo++,
        coa_id: budgetCoaId,
        debit: amountStr,
        credit: '0.00',
        dimension: 'budget',
        memo: 'Realisasi anggaran simultan',
      },
      {
        line_no: lineNo++,
        coa_id: budgetContraCoaId,
        debit: '0.00',
        credit: amountStr,
        dimension: 'budget',
        memo: 'Kontra realisasi anggaran',
      }
    );
  }

  return {
    entry_mode: entryMode,
    entry_date: toIsoDateOnly(),
    description: `Auto-Post [${transaction.transaction_number || 'TRX'}]: ${
      transaction.reference_title || '-'
    }`,
    receipt_hash_sha256: entryMode !== 'double' ? proofSha256 : null,
    is_manual: false,
    is_posted: true,
    is_reversal: false,
    lines,
  };
}

/**
 * Menghasilkan Jurnal Koreksi / Pembalik (Reversal Entry) karena jurnal terposting bersifat immutable.
 */
export function buildReversalJournalPayload(originalEntry, reason = 'Koreksi Jurnal') {
  const reversedLines = (originalEntry.lines || []).map((line, index) => ({
    line_no: index + 1,
    coa_id: line.coa_id,
    debit: line.credit,
    credit: line.debit,
    dimension: line.dimension || 'accrual',
    memo: `Pembalik: ${line.memo || originalEntry.entry_number}`,
  }));

  return {
    entry_mode: originalEntry.entry_mode || 'double',
    entry_date: toIsoDateOnly(),
    description: `REVERSAL [${originalEntry.entry_number}]: ${reason}`,
    receipt_hash_sha256: originalEntry.receipt_hash_sha256 || null,
    is_manual: true,
    is_posted: true,
    is_reversal: true,
    reversed_entry_id: originalEntry.id,
    lines: reversedLines,
  };
}
