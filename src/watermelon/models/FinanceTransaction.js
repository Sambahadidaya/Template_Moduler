import { Model } from '@nozbe/watermelondb';

export class FinanceTransaction extends Model {
  static table = 'finance_transactions';

  get transactionNumber() {
    return this._getRaw('transaction_number');
  }

  get receiptNumber() {
    return this._getRaw('receipt_number');
  }

  get invoiceNumber() {
    return this._getRaw('invoice_number');
  }

  get idempotencyKey() {
    return this._getRaw('idempotency_key');
  }

  get direction() {
    return this._getRaw('direction');
  }

  get qty() {
    return Number(this._getRaw('qty') || 1);
  }

  get unitAmount() {
    return this._getRaw('unit_amount') || '0.00';
  }

  get amount() {
    return this._getRaw('amount') || '0.00';
  }

  get paymentCoaId() {
    return this._getRaw('payment_coa_id');
  }

  get counterpartCoaId() {
    return this._getRaw('counterpart_coa_id');
  }

  get payerOrPayee() {
    return this._getRaw('payer_or_payee');
  }

  get referenceTitle() {
    return this._getRaw('reference_title');
  }

  get status() {
    return this._getRaw('status');
  }

  get notes() {
    return this._getRaw('notes');
  }
}
