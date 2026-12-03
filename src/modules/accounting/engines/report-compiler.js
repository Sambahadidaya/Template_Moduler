import { fromScaledCentsToNumericString, toScaledCentsBigInt } from '@/lib/currency';
import { buildGeneralLedger } from './ledger-aggregator';

export function compileFinancialReports(coaAccounts = [], journalBundle = {}) {
  const ledger = buildGeneralLedger(coaAccounts, journalBundle);

  const revenues = ledger.filter((a) => a.account_type === 'revenue');
  const expenses = ledger.filter((a) => a.account_type === 'expense');
  const assets = ledger.filter((a) => a.account_type === 'asset');
  const liabilities = ledger.filter((a) => a.account_type === 'liability');
  const equities = ledger.filter((a) => a.account_type === 'equity');

  const sumEnding = (items) =>
    items.reduce((acc, item) => acc + toScaledCentsBigInt(item.ending_balance), 0n);

  const totalRevenueCents = sumEnding(revenues);
  const totalExpenseCents = sumEnding(expenses);
  const netIncomeCents = totalRevenueCents - totalExpenseCents;

  const totalAssetCents = sumEnding(assets);
  const totalLiabilityCents = sumEnding(liabilities);
  const totalEquityBaseCents = sumEnding(equities);
  const totalLiabilityAndEquityCents =
    totalLiabilityCents + totalEquityBaseCents + netIncomeCents;

  const cashAccountIds = new Set(
    coaAccounts.filter((c) => c.is_payment_method).map((c) => c.id)
  );
  let cashInflowCents = 0n;
  let cashOutflowCents = 0n;

  for (const acc of ledger) {
    if (cashAccountIds.has(acc.coa_id)) {
      cashInflowCents += toScaledCentsBigInt(acc.total_debit);
      cashOutflowCents += toScaledCentsBigInt(acc.total_credit);
    }
  }

  return {
    incomeStatement: {
      revenues,
      expenses,
      total_revenue: fromScaledCentsToNumericString(totalRevenueCents),
      total_expense: fromScaledCentsToNumericString(totalExpenseCents),
      net_income: fromScaledCentsToNumericString(netIncomeCents),
    },
    balanceSheet: {
      assets,
      liabilities,
      equities,
      current_earnings: fromScaledCentsToNumericString(netIncomeCents),
      total_assets: fromScaledCentsToNumericString(totalAssetCents),
      total_liabilities: fromScaledCentsToNumericString(totalLiabilityCents),
      total_equities: fromScaledCentsToNumericString(totalEquityBaseCents),
      total_liabilities_and_equity: fromScaledCentsToNumericString(
        totalLiabilityAndEquityCents
      ),
      is_balanced: totalAssetCents === totalLiabilityAndEquityCents,
    },
    cashFlow: {
      cash_inflow: fromScaledCentsToNumericString(cashInflowCents),
      cash_outflow: fromScaledCentsToNumericString(cashOutflowCents),
      net_cash_change: fromScaledCentsToNumericString(cashInflowCents - cashOutflowCents),
    },
  };
}
