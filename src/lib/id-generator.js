import { customAlphabet, nanoid } from 'nanoid';

const slugAlphabet = customAlphabet('23456789abcdefghjkmnpqrstuvwxyz', 10);
const seqDigitsAlphabet = customAlphabet('0123456789', 6);

export function generateShortSlug() {
  return slugAlphabet();
}

export function generateIdempotencyKey(prefix = 'idem') {
  return `${prefix}_${nanoid(24)}`;
}

export function generateOfflinePreviewNumber(prefix = 'TRX') {
  const now = new Date();
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  return `${prefix}-${ym}-${seqDigitsAlphabet()}`;
}

export function generateLocalRecordId() {
  return crypto.randomUUID();
}
