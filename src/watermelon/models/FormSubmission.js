import { Model } from '@nozbe/watermelondb';

export class FormSubmission extends Model {
  static table = 'form_submissions';

  get submissionNumber() {
    return this._getRaw('submission_number');
  }

  get formId() {
    return this._getRaw('form_id');
  }

  get respondentName() {
    return this._getRaw('respondent_name');
  }

  get qty() {
    return Number(this._getRaw('qty') || 1);
  }

  get amount() {
    return this._getRaw('amount') || '0.00';
  }

  get status() {
    return this._getRaw('status');
  }

  get answers() {
    try {
      return JSON.parse(this._getRaw('answers_json') || '{}');
    } catch {
      return {};
    }
  }
}
