'use client';

import { useMemo, useState } from 'react';
import {
  buildAccountingWorksheet,
  buildGeneralLedger,
  buildTrialBalance,
} from '../engines/ledger-aggregator';
import { compileFinancialReports } from '../engines/report-compiler';

export function useAccountingLedger({
  initialCoaAccounts = [],
  initialJournalEntries = [],
}) {
  const [coaAccounts, setCoaAccounts] = useState(initialCoaAccounts);
  const [journalEntries, setJournalEntries] = useState(initialJournalEntries);

  const computed = useMemo(() => {
    const ledger = buildGeneralLedger(coaAccounts, journalEntries);
    const trialBalance = buildTrialBalance(coaAccounts, journalEntries);
    const worksheet = buildAccountingWorksheet(coaAccounts, journalEntries);
    const reports = compileFinancialReports(coaAccounts, journalEntries);
    return { ledger, trialBalance, worksheet, reports };
  }, [coaAccounts, journalEntries]);

  const appendJournalEntry = (newEntry) => {
    setJournalEntries((prev) => [newEntry, ...prev]);
  };

  const upsertCoa = (account) => {
    setCoaAccounts((prev) => {
      const exists = prev.some((c) => c.id === account.id);
      if (exists) return prev.map((c) => (c.id === account.id ? account : c));
      return [...prev, account];
    });
  };

  return {
    coaAccounts,
    journalEntries,
    ...computed,
    appendJournalEntry,
    upsertCoa,
  };
}
