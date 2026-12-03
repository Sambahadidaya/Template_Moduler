import { Model } from '@nozbe/watermelondb';

export class CoaAccount extends Model {
  static table = 'coa_accounts';

  get code() {
    return this._getRaw('code');
  }

  get name() {
    return this._getRaw('name');
  }

  get accountType() {
    return this._getRaw('account_type');
  }

  get normalBalance() {
    return this._getRaw('normal_balance');
  }

  get isPaymentMethod() {
    return Boolean(this._getRaw('is_payment_method'));
  }

  get isActive() {
    return Boolean(this._getRaw('is_active'));
  }

  get sortOrder() {
    return Number(this._getRaw('sort_order') || 0);
  }
}
