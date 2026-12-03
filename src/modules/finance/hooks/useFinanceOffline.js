'use client';

import { useCallback, useState } from 'react';
import { createOfflineRepository } from '@db/repository.factory';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { multiplyUnitByQty } from '@/lib/currency';
import {
  generateIdempotencyKey,
  generateOfflinePreviewNumber,
} from '@/lib/id-generator';
import { createFinanceTransactionAction } from '../actions/transaction.action';

const txRepo = createOfflineRepository('finance_transactions');

export function useFinanceOffline(initialTransactions = []) {
  const { isOnline } = useNetworkStatus();
  const [transactions, setTransactions] = useState(initialTransactions);
  const [submitting, setSubmitting] = useState(false);

  const recordTransaction = useCallback(
    async (formValues) => {
      setSubmitting(true);
      const idempotencyKey = generateIdempotencyKey('tx');

      try {
        if (isOnline) {
          const res = await createFinanceTransactionAction({
            ...formValues,
            idempotency_key: idempotencyKey,
          });
          if (!res.ok) {
            return { ok: false, error: res.error };
          }
          setTransactions((prev) => [res.transaction, ...prev]);
          return { ok: true, mode: 'online', transaction: res.transaction };
        }

        const computedAmount = multiplyUnitByQty(formValues.unit_amount, formValues.qty);
        const offlineRecord = await txRepo.insertOffline({
          transaction_number: generateOfflinePreviewNumber('TRX'),
          idempotency_key: idempotencyKey,
          direction: formValues.direction,
          qty: Number(formValues.qty || 1),
          unit_amount: String(formValues.unit_amount),
          amount: computedAmount,
          payment_coa_id: formValues.payment_coa_id,
          counterpart_coa_id: formValues.counterpart_coa_id,
          payer_or_payee: formValues.payer_or_payee,
          reference_title: formValues.reference_title,
          status: 'pending',
          notes: formValues.notes || '',
        });

        setTransactions((prev) => [offlineRecord, ...prev]);
        return { ok: true, mode: 'offline', transaction: offlineRecord };
      } finally {
        setSubmitting(false);
      }
    },
    [isOnline]
  );

  const removeTransaction = useCallback(async (transactionId) => {
    await txRepo.removeLocal(transactionId);
    setTransactions((prev) => prev.filter((item) => item.id !== transactionId));
  }, []);

  return {
    isOnline,
    transactions,
    submitting,
    recordTransaction,
    removeTransaction,
  };
}
