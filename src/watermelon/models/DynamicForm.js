import { Model } from '@nozbe/watermelondb';

export class DynamicForm extends Model {
  static table = 'dynamic_forms';

  get shortId() {
    return this._getRaw('short_id');
  }

  get customSlug() {
    return this._getRaw('custom_slug');
  }

  get title() {
    return this._getRaw('title');
  }

  get descriptionMd() {
    return this._getRaw('description_md');
  }

  get unitAmount() {
    return this._getRaw('unit_amount') || '0.00';
  }

  get isPublished() {
    return Boolean(this._getRaw('is_published'));
  }

  get fields() {
    try {
      return JSON.parse(this._getRaw('fields_json') || '[]');
    } catch {
      return [];
    }
  }
}
