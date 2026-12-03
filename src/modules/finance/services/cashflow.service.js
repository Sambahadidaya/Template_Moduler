import { addAmounts, subtractAmounts } from '@/lib/currency';
import { createSupabaseServerClient } from '@/supabase/server';

const MONTH_LABELS_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

function buildRealMonthlySeries(transactions = []) {
  const validTxs = transactions.filter((t) => t.status === 'valid');
  if (validTxs.length === 0) return [];

  const buckets = new Map();

  for (const tx of validTxs) {
    const rawDate = tx.verified_at || tx.created_at;
    if (!rawDate) continue;
    const d = new Date(rawDate);
    if (Number.isNaN(d.getTime())) continue;

    const year = d.getFullYear();
    const monthIdx = d.getMonth();
    const ymKey = `${year}-${String(monthIdx + 1).padStart(2, '0')}`;
    const label = `${MONTH_LABELS_ID[monthIdx]} ${year}`;

    if (!buckets.has(ymKey)) {
      buckets.set(ymKey, { ymKey, period: label, inList: [], outList: [] });
    }
    const bucket = buckets.get(ymKey);
    if (tx.direction === 'in') {
      bucket.inList.push(tx.amount);
    } else if (tx.direction === 'out') {
      bucket.outList.push(tx.amount);
    }
  }

  return Array.from(buckets.values())
    .sort((a, b) => a.ymKey.localeCompare(b.ymKey))
    .slice(-6)
    .map((b) => ({
      period: b.period,
      cashIn: Number(addAmounts(...b.inList)),
      cashOut: Number(addAmounts(...b.outList)),
    }));
}

export async function listFinanceTransactions() {
  try {
    const supabase = await createSupabaseServerClient();
    let { data, error } = await supabase
      .from('finance_transactions')
      .select('*, form_submissions(proof_storage_path, submission_number)')
      .order('created_at', { ascending: false })
      .limit(250);

    if (error) {
      const retry = await supabase
        .from('finance_transactions')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(250);
      data = retry.data;
      error = retry.error;
    }

    if (!error && Array.isArray(data)) {
      return data.map((row) => ({
        ...row,
        proof_storage_path:
          row.proof_storage_path || row.form_submissions?.proof_storage_path || null,
        submission_number: row.form_submissions?.submission_number || null,
      }));
    }
  } catch {
    // Kembalikan daftar kosong bila koneksi bermasalah
  }
  return [];
}

export async function listPendingPaymentSubmissions() {
  try {
    const supabase = await createSupabaseServerClient();
    let { data, error } = await supabase
      .from('form_submissions')
      .select('*, dynamic_forms(title, form_type), coa_accounts(name), payment_methods(name, method_type)')
      .eq('status', 'pending')
      .order('submitted_at', { ascending: true });

    if (error) {
      const retry = await supabase
        .from('form_submissions')
        .select('*, dynamic_forms(title), coa_accounts(name)')
        .eq('status', 'pending')
        .order('submitted_at', { ascending: true });
      data = retry.data;
      error = retry.error;
    }

    if (!error && Array.isArray(data)) {
      return data
        .filter((row) => row.dynamic_forms?.form_type !== 'standard')
        .map((row) => ({
          ...row,
          form_title: row.dynamic_forms?.title || '-',
          payment_method_name: row.payment_methods?.name || row.coa_accounts?.name || '-',
        }));
    }
  } catch {
    // Kembalikan daftar kosong
  }
  return [];
}

export async function getFinanceDashboardSummary() {
  const [transactions, pendingQueue] = await Promise.all([
    listFinanceTransactions(),
    listPendingPaymentSubmissions(),
  ]);

  const validIn = transactions
    .filter((t) => t.status === 'valid' && t.direction === 'in')
    .map((t) => t.amount);
  const validOut = transactions
    .filter((t) => t.status === 'valid' && t.direction === 'out')
    .map((t) => t.amount);

  const totalCashIn = addAmounts(...validIn);
  const totalCashOut = addAmounts(...validOut);
  const netCash = subtractAmounts(totalCashIn, totalCashOut);

  return {
    totalCashIn,
    totalCashOut,
    netCash,
    validCount: transactions.filter((t) => t.status === 'valid').length,
    pendingCount: pendingQueue.length,
    recentTransactions: transactions.slice(0, 8),
    monthlySeries: buildRealMonthlySeries(transactions),
  };
}
