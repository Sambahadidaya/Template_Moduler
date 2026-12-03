import crypto from 'node:crypto';
import { getServerEnv } from '@/config/env.server';

function deriveAesKey() {
  const { ENCRYPTION_MASTER_KEY } = getServerEnv();
  if (/^[0-9a-fA-F]{64}$/.test(ENCRYPTION_MASTER_KEY)) {
    return Buffer.from(ENCRYPTION_MASTER_KEY, 'hex');
  }
  return crypto.createHash('sha256').update(ENCRYPTION_MASTER_KEY, 'utf8').digest();
}

export function encryptSensitiveData(plainText) {
  const key = deriveAesKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);

  const encrypted = Buffer.concat([
    cipher.update(String(plainText ?? ''), 'utf8'),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return `${iv.toString('base64url')}.${authTag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function decryptSensitiveData(cipherPayload) {
  if (!cipherPayload || typeof cipherPayload !== 'string') return '';
  const parts = cipherPayload.split('.');
  if (parts.length !== 3) {
    throw new Error('Format payload terenkripsi tidak valid');
  }

  const [ivB64, tagB64, dataB64] = parts;
  const key = deriveAesKey();
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(ivB64, 'base64url')
  );
  decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, 'base64url')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function sha256Hex(bufferOrString) {
  return crypto.createHash('sha256').update(bufferOrString).digest('hex');
}

export function hashIpAddress(rawIp = '0.0.0.0') {
  const { APP_SIGNING_SECRET } = getServerEnv();
  return crypto
    .createHmac('sha256', APP_SIGNING_SECRET)
    .update(String(rawIp))
    .digest('hex');
}

export function signDocumentPayload(payloadString) {
  const { APP_SIGNING_SECRET } = getServerEnv();
  return crypto
    .createHmac('sha256', APP_SIGNING_SECRET)
    .update(String(payloadString))
    .digest('hex');
}

export function verifyDocumentSignature(payloadString, providedSignatureHex) {
  const expected = signDocumentPayload(payloadString);
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(String(providedSignatureHex || ''), 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function signHmacSha256(secret, payloadString) {
  return crypto
    .createHmac('sha256', String(secret))
    .update(String(payloadString))
    .digest('hex');
}

export function verifyHmacSha256(secret, payloadString, providedSignatureHex) {
  if (!secret || !providedSignatureHex) return false;
  const cleanedHex = String(providedSignatureHex).trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(cleanedHex)) return false;
  const expected = signHmacSha256(secret, payloadString).toLowerCase();
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(cleanedHex, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
