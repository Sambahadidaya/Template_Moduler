import { Model } from '@nozbe/watermelondb';

export class JournalEntry extends Model {
  static table = 'journal_entries';

  get entryNumber() {
    return this._getRaw('entry_number');
  }

  get entryMode() {
    return this._getRaw('entry_mode');
  }

  get entryDate() {
    return this._getRaw('entry_date');
  }

  get description() {
    return this._getRaw('description');
  }

  get receiptHashSha256() {
    return this._getRaw('receipt_hash_sha256');
  }

  get lines() {
    try {
      return JSON.parse(this._getRaw('lines_json') || '[]');
    } catch {
      return [];
    }
  }

  get isPosted() {
    return Boolean(this._getRaw('is_posted'));
  }

  get isReversal() {
    return Boolean(this._getRaw('is_reversal'));
  }
}
