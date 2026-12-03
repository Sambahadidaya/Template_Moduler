import { Model } from '@nozbe/watermelondb';

export class PrintTemplate extends Model {
  static table = 'print_templates';

  get templateType() {
    return this._getRaw('template_type');
  }

  get name() {
    return this._getRaw('name');
  }

  get paperWidthMm() {
    return Number(this._getRaw('paper_width_mm') || 210);
  }

  get paperHeightMm() {
    return Number(this._getRaw('paper_height_mm') || 148);
  }

  get layout() {
    try {
      return JSON.parse(this._getRaw('layout_json') || '[]');
    } catch {
      return [];
    }
  }

  get isDefault() {
    return Boolean(this._getRaw('is_default'));
  }
}
