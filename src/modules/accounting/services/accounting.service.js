import { createSupabaseServerClient } from '@/supabase/server';
import {
  buildAccountingWorksheet,
  buildGeneralLedger,
  buildTrialBalance,
} from '../engines/ledger-aggregator';
import { compileFinancialReports } from '../engines/report-compiler';

export async function getCoaAccounts({ onlyPaymentMethods = false } = {}) {
  try {
    const supabase = await createSupabaseServerClient();
    let query = supabase
      .from('coa_accounts')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', { ascending: true });

    if (onlyPaymentMethods) {
      query = query.eq('is_payment_method', true);
    }

    const { data, error } = await query;
    if (!error && Array.isArray(data)) {
      return data;
    }
  } catch {
    // Kembalikan array kosong bila belum ada data di database
  }

  return [];
}

export async function getAccountingSettings() {
  try {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase
      .from('accounting_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle();
    if (data) return data;
  } catch {
    // Fallback struktur konfigurasi kosong tanpa UUID palsu
  }

  return {
    id: 1,
    auto_post_from_finance: true,
    entry_mode: 'double',
    default_revenue_coa_id: null,
    default_budget_coa_id: null,
    default_budget_contra_coa_id: null,
  };
}

export async function getJournalEntriesWithLines() {
  try {
    const supabase = await createSupabaseServerClient();
    let { data, error } = await supabase
      .from('journal_entries')
      .select(
        'id, entry_number, source_transaction_id, entry_mode, entry_date, description, receipt_hash_sha256, is_manual, is_posted, is_reversal, created_at, finance_transactions(transaction_number, form_submissions(proof_storage_path, submission_number)), journal_lines(id, line_no, coa_id, debit, credit, dimension, memo)'
      )
      .eq('is_reversal', false)
      .order('entry_date', { ascending: false });

    if (error) {
      const retry = await supabase
        .from('journal_entries')
        .select(
          'id, entry_number, source_transaction_id, entry_mode, entry_date, description, receipt_hash_sha256, is_manual, is_posted, is_reversal, created_at, journal_lines(id, line_no, coa_id, debit, credit, dimension, memo)'
        )
        .eq('is_reversal', false)
        .order('entry_date', { ascending: false });
      data = retry.data;
      error = retry.error;
    }

    if (!error && Array.isArray(data)) {
      return data.map((row) => ({
        ...row,
        proof_storage_path:
          row.finance_transactions?.form_submissions?.proof_storage_path || null,
        lines: (row.journal_lines || []).sort((a, b) => a.line_no - b.line_no),
      }));
    }
  } catch {
    // Kembalikan array kosong
  }

  return [];
}

export async function getAdjustingEntriesWithLines() {
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from('adjusting_entries')
      .select(
        'id, entry_number, period_ym, entry_date, adjustment_type, description, is_posted, created_at, adjusting_lines(id, line_no, coa_id, debit, credit, memo)'
      )
      .order('entry_date', { ascending: false });

    if (!error && Array.isArray(data)) {
      return data.map((row) => ({
        ...row,
        lines: (row.adjusting_lines || []).sort((a, b) => a.line_no - b.line_no),
      }));
    }
  } catch {
    return [];
  }

  return [];
}

export async function getCorrectingEntriesWithLines() {
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from('correcting_entries')
      .select(
        'id, entry_number, period_ym, entry_date, correction_type, original_journal_id, original_adjusting_id, reason, description, is_posted, created_at, correcting_lines(id, line_no, coa_id, debit, credit, memo)'
      )
      .order('entry_date', { ascending: false });

    if (!error && Array.isArray(data)) {
      return data.map((row) => ({
        ...row,
        lines: (row.correcting_lines || []).sort((a, b) => a.line_no - b.line_no),
      }));
    }
  } catch {
    return [];
  }

  return [];
}

export async function getCompleteAccountingSnapshot() {
  const [
    coaAccounts,
    generalEntries,
    adjustingEntries,
    correctingEntries,
    settings,
  ] = await Promise.all([
    getCoaAccounts(),
    getJournalEntriesWithLines(),
    getAdjustingEntriesWithLines(),
    getCorrectingEntriesWithLines(),
    getAccountingSettings(),
  ]);

  const journalBundle = {
    generalEntries,
    adjustingEntries,
    correctingEntries,
  };

  const ledger = buildGeneralLedger(coaAccounts, journalBundle);
  const trialBalance = buildTrialBalance(coaAccounts, journalBundle);
  const worksheet = buildAccountingWorksheet(coaAccounts, journalBundle);
  const reports = compileFinancialReports(coaAccounts, journalBundle);

  return {
    coaAccounts,
    journalEntries: generalEntries,
    generalEntries,
    adjustingEntries,
    correctingEntries,
    settings,
    ledger,
    trialBalance,
    worksheet,
    reports,
  };
}
