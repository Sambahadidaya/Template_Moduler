import { fromScaledCentsToNumericString, toScaledCentsBigInt } from '@/lib/currency';

/**
 * Mesin Agregasi Siklus Akuntansi Profesional (3 Tabel Jurnal Terpisah):
 * 1. Jurnal Umum + Koreksi atas Jurnal Umum -> Neraca Saldo Sebelum Penyesuaian
 * 2. Jurnal Penyesuaian + Koreksi atas Penyesuaian -> Kolom Penyesuaian
 * 3. Gabungan (1 + 2) -> Buku Besar, Neraca Saldo Setelah Penyesuaian, & Neraca Lajur 10 Kolom
 */

function normalizeJournalStreams(journalBundle = {}) {
  if (Array.isArray(journalBundle)) {
    return {
      generalEntries: journalBundle.filter((e) => !e.is_reversal),
      adjustingEntries: [],
      correctingEntries: [],
    };
  }
  return {
    generalEntries: (journalBundle.generalEntries || []).filter((e) => !e.is_reversal),
    adjustingEntries: journalBundle.adjustingEntries || [],
    correctingEntries: journalBundle.correctingEntries || [],
  };
}

function flattenTaggedLines(journalBundle) {
  const { generalEntries, adjustingEntries, correctingEntries } =
    normalizeJournalStreams(journalBundle);

  const items = [];

  for (const entry of generalEntries) {
    for (const line of entry.lines || entry.journal_lines || []) {
      if ((line.dimension || 'accrual') !== 'accrual') continue;
      items.push({
        stage: 'general',
        sourceLabel: 'Jurnal Umum',
        entry_id: entry.id,
        entry_number: entry.entry_number,
        entry_date: entry.entry_date,
        description: entry.description,
        coa_id: line.coa_id,
        debit: line.debit,
        credit: line.credit,
        memo: line.memo || '',
      });
    }
  }

  for (const entry of adjustingEntries) {
    for (const line of entry.lines || entry.adjusting_lines || []) {
      items.push({
        stage: 'adjusting',
        sourceLabel: 'Penyesuaian',
        entry_id: entry.id,
        entry_number: entry.entry_number,
        entry_date: entry.entry_date,
        description: entry.description,
        coa_id: line.coa_id,
        debit: line.debit,
        credit: line.credit,
        memo: line.memo || '',
      });
    }
  }

  for (const entry of correctingEntries) {
    const affectsAdjusting = Boolean(entry.original_adjusting_id);
    for (const line of entry.lines || entry.correcting_lines || []) {
      items.push({
        stage: affectsAdjusting ? 'adjusting' : 'general',
        sourceLabel: 'Koreksi',
        entry_id: entry.id,
        entry_number: entry.entry_number,
        entry_date: entry.entry_date,
        description: `${entry.description} (${entry.reason || 'Koreksi'})`,
        coa_id: line.coa_id,
        debit: line.debit,
        credit: line.credit,
        memo: line.memo || '',
      });
    }
  }

  return items.sort((a, b) => {
    const cmpDate = String(a.entry_date || '').localeCompare(String(b.entry_date || ''));
    if (cmpDate !== 0) return cmpDate;
    return String(a.entry_number || '').localeCompare(String(b.entry_number || ''));
  });
}

export function buildGeneralLedger(coaAccounts = [], journalBundle = {}) {
  const coaMap = new Map();
  for (const acc of coaAccounts) {
    coaMap.set(acc.id, {
      ...acc,
      mutations: [],
      unadjustedDebitCents: 0n,
      unadjustedCreditCents: 0n,
      adjustingDebitCents: 0n,
      adjustingCreditCents: 0n,
      totalDebitCents: 0n,
      totalCreditCents: 0n,
      endingBalanceCents: 0n,
    });
  }

  const allLines = flattenTaggedLines(journalBundle);

  for (const item of allLines) {
    const bucket = coaMap.get(item.coa_id);
    if (!bucket) continue;

    const debitCents = toScaledCentsBigInt(item.debit);
    const creditCents = toScaledCentsBigInt(item.credit);

    if (item.stage === 'adjusting') {
      bucket.adjustingDebitCents += debitCents;
      bucket.adjustingCreditCents += creditCents;
    } else {
      bucket.unadjustedDebitCents += debitCents;
      bucket.unadjustedCreditCents += creditCents;
    }

    bucket.totalDebitCents += debitCents;
    bucket.totalCreditCents += creditCents;

    const delta =
      bucket.normal_balance === 'debit'
        ? debitCents - creditCents
        : creditCents - debitCents;
    bucket.endingBalanceCents += delta;

    bucket.mutations.push({
      id: `${item.entry_id}_${bucket.mutations.length + 1}`,
      entry_id: item.entry_id,
      entry_number: item.entry_number,
      source_label: item.sourceLabel,
      entry_date: item.entry_date,
      description: item.description,
      memo: item.memo,
      debit: fromScaledCentsToNumericString(debitCents),
      credit: fromScaledCentsToNumericString(creditCents),
      running_balance: fromScaledCentsToNumericString(bucket.endingBalanceCents),
    });
  }

  return Array.from(coaMap.values()).map((acc) => {
    const unadjNet =
      acc.normal_balance === 'debit'
        ? acc.unadjustedDebitCents - acc.unadjustedCreditCents
        : acc.unadjustedCreditCents - acc.unadjustedDebitCents;

    return {
      coa_id: acc.id,
      code: acc.code,
      name: acc.name,
      account_type: acc.account_type,
      normal_balance: acc.normal_balance,
      unadjusted_debit: fromScaledCentsToNumericString(acc.unadjustedDebitCents),
      unadjusted_credit: fromScaledCentsToNumericString(acc.unadjustedCreditCents),
      unadjusted_balance: fromScaledCentsToNumericString(unadjNet),
      adjusting_debit: fromScaledCentsToNumericString(acc.adjustingDebitCents),
      adjusting_credit: fromScaledCentsToNumericString(acc.adjustingCreditCents),
      total_debit: fromScaledCentsToNumericString(acc.totalDebitCents),
      total_credit: fromScaledCentsToNumericString(acc.totalCreditCents),
      ending_balance: fromScaledCentsToNumericString(acc.endingBalanceCents),
      mutations: acc.mutations,
    };
  });
}

function computeBalanceColumnsFromNet(normalBalance, netCents) {
  let debitCol = 0n;
  let creditCol = 0n;
  if (normalBalance === 'debit') {
    if (netCents >= 0n) debitCol = netCents;
    else creditCol = -netCents;
  } else {
    if (netCents >= 0n) creditCol = netCents;
    else debitCol = -netCents;
  }
  return { debitCol, creditCol };
}

export function buildTrialBalance(coaAccounts = [], journalBundle = {}) {
  const ledger = buildGeneralLedger(coaAccounts, journalBundle).filter(
    (acc) => acc.account_type !== 'budget'
  );

  let unadjSumD = 0n;
  let unadjSumC = 0n;
  let adjSumD = 0n;
  let adjSumC = 0n;

  const unadjustedRows = [];
  const adjustedRows = [];

  for (const acc of ledger) {
    const uNet = toScaledCentsBigInt(acc.unadjusted_balance);
    const uCols = computeBalanceColumnsFromNet(acc.normal_balance, uNet);
    unadjSumD += uCols.debitCol;
    unadjSumC += uCols.creditCol;

    unadjustedRows.push({
      coa_id: acc.coa_id,
      code: acc.code,
      name: acc.name,
      account_type: acc.account_type,
      debit_balance: fromScaledCentsToNumericString(uCols.debitCol),
      credit_balance: fromScaledCentsToNumericString(uCols.creditCol),
    });

    const aNet = toScaledCentsBigInt(acc.ending_balance);
    const aCols = computeBalanceColumnsFromNet(acc.normal_balance, aNet);
    adjSumD += aCols.debitCol;
    adjSumC += aCols.creditCol;

    adjustedRows.push({
      coa_id: acc.coa_id,
      code: acc.code,
      name: acc.name,
      account_type: acc.account_type,
      debit_balance: fromScaledCentsToNumericString(aCols.debitCol),
      credit_balance: fromScaledCentsToNumericString(aCols.creditCol),
    });
  }

  return {
    // Kompatibilitas default mengacu ke Neraca Saldo Disesuaikan
    rows: adjustedRows,
    total_debit: fromScaledCentsToNumericString(adjSumD),
    total_credit: fromScaledCentsToNumericString(adjSumC),
    is_balanced: adjSumD === adjSumC,
    unadjusted: {
      rows: unadjustedRows,
      total_debit: fromScaledCentsToNumericString(unadjSumD),
      total_credit: fromScaledCentsToNumericString(unadjSumC),
      is_balanced: unadjSumD === unadjSumC,
    },
    adjusted: {
      rows: adjustedRows,
      total_debit: fromScaledCentsToNumericString(adjSumD),
      total_credit: fromScaledCentsToNumericString(adjSumC),
      is_balanced: adjSumD === adjSumC,
    },
  };
}

/**
 * Neraca Lajur Standar 10 Kolom:
 * 1-2: Neraca Saldo (Sebelum Penyesuaian)
 * 3-4: Jurnal Penyesuaian
 * 5-6: Neraca Saldo Disesuaikan (NSD)
 * 7-8: Laba Rugi
 * 9-10: Posisi Keuangan (Neraca)
 */
export function buildAccountingWorksheet(coaAccounts = [], journalBundle = {}) {
  const ledger = buildGeneralLedger(coaAccounts, journalBundle).filter(
    (acc) => acc.account_type !== 'budget'
  );

  let totNsD = 0n;
  let totNsC = 0n;
  let totAdjD = 0n;
  let totAdjC = 0n;
  let totNsdD = 0n;
  let totNsdC = 0n;
  let totLrD = 0n;
  let totLrC = 0n;
  let totBsD = 0n;
  let totBsC = 0n;

  const rows = ledger.map((acc) => {
    const nsCols = computeBalanceColumnsFromNet(
      acc.normal_balance,
      toScaledCentsBigInt(acc.unadjusted_balance)
    );
    const adjD = toScaledCentsBigInt(acc.adjusting_debit);
    const adjC = toScaledCentsBigInt(acc.adjusting_credit);
    const nsdCols = computeBalanceColumnsFromNet(
      acc.normal_balance,
      toScaledCentsBigInt(acc.ending_balance)
    );

    const isNominal = acc.account_type === 'revenue' || acc.account_type === 'expense';
    const isReal =
      acc.account_type === 'asset' ||
      acc.account_type === 'liability' ||
      acc.account_type === 'equity';

    const lrD = isNominal ? nsdCols.debitCol : 0n;
    const lrC = isNominal ? nsdCols.creditCol : 0n;
    const bsD = isReal ? nsdCols.debitCol : 0n;
    const bsC = isReal ? nsdCols.creditCol : 0n;

    totNsD += nsCols.debitCol;
    totNsC += nsCols.creditCol;
    totAdjD += adjD;
    totAdjC += adjC;
    totNsdD += nsdCols.debitCol;
    totNsdC += nsdCols.creditCol;
    totLrD += lrD;
    totLrC += lrC;
    totBsD += bsD;
    totBsC += bsC;

    return {
      coa_id: acc.coa_id,
      code: acc.code,
      name: acc.name,
      account_type: acc.account_type,
      ns_debit: fromScaledCentsToNumericString(nsCols.debitCol),
      ns_credit: fromScaledCentsToNumericString(nsCols.creditCol),
      adj_debit: fromScaledCentsToNumericString(adjD),
      adj_credit: fromScaledCentsToNumericString(adjC),
      nsd_debit: fromScaledCentsToNumericString(nsdCols.debitCol),
      nsd_credit: fromScaledCentsToNumericString(nsdCols.creditCol),
      income_debit: fromScaledCentsToNumericString(lrD),
      income_credit: fromScaledCentsToNumericString(lrC),
      balance_debit: fromScaledCentsToNumericString(bsD),
      balance_credit: fromScaledCentsToNumericString(bsC),
    };
  });

  const netIncomeCents = totLrC - totLrD;

  return {
    rows,
    totals: {
      ns_debit: fromScaledCentsToNumericString(totNsD),
      ns_credit: fromScaledCentsToNumericString(totNsC),
      adj_debit: fromScaledCentsToNumericString(totAdjD),
      adj_credit: fromScaledCentsToNumericString(totAdjC),
      nsd_debit: fromScaledCentsToNumericString(totNsdD),
      nsd_credit: fromScaledCentsToNumericString(totNsdC),
      income_debit: fromScaledCentsToNumericString(totLrD),
      income_credit: fromScaledCentsToNumericString(totLrC),
      balance_debit: fromScaledCentsToNumericString(totBsD),
      balance_credit: fromScaledCentsToNumericString(totBsC),
      net_income: fromScaledCentsToNumericString(netIncomeCents),
    },
    is_balanced: totNsD === totNsC && totAdjD === totAdjC && totNsdD === totNsdC,
  };
}
