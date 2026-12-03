import { Model } from '@nozbe/watermelondb';

export class SyncQueueItem extends Model {
  static table = 'sync_queue_items';

  get targetTable() {
    return this._getRaw('target_table');
  }

  get recordId() {
    return this._getRaw('record_id');
  }

  get operation() {
    return this._getRaw('operation');
  }

  get payload() {
    try {
      return JSON.parse(this._getRaw('payload_json') || '{}');
    } catch {
      return {};
    }
  }

  get retryCount() {
    return Number(this._getRaw('retry_count') || 0);
  }
}
