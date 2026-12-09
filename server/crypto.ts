import crypto from 'node:crypto';

const PICKUP_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generatePickupCode(): string {
  const bytes = crypto.randomBytes(6);
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += PICKUP_ALPHABET[bytes[i] % PICKUP_ALPHABET.length];
  }
  return code;
}

export function generateQrToken(): string {
  return crypto.randomBytes(16).toString('hex'); // 128-bit random token
}

function normalizeAesKey(keyInput: string): Buffer {
  if (/^[0-9a-fA-F]{64}$/.test(keyInput)) {
    return Buffer.from(keyInput, 'hex');
  }
  return crypto.createHash('sha256').update(keyInput, 'utf8').digest();
}

export function computePickupCodeHmac(code: string, pepper: string): string {
  return crypto
    .createHmac('sha256', pepper)
    .update(code.trim().toUpperCase(), 'utf8')
    .digest('hex');
}

export function verifyPickupCodeHmac(
  submittedCode: string,
  expectedHmacHex: string,
  pepper: string,
): boolean {
  const computedHex = computePickupCodeHmac(submittedCode, pepper);
  const a = Buffer.from(computedHex, 'hex');
  const b = Buffer.from(expectedHmacHex, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function encryptPickupCode(plainCode: string, encKey: string): string {
  const key = normalizeAesKey(encKey);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plainCode, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptPickupCode(payload: string, encKey: string): string {
  const parts = payload.split(':');
  if (parts.length !== 3) {
    throw new Error('Malformed encrypted pickup code payload');
  }
  const [ivB64, tagB64, dataB64] = parts;
  const key = normalizeAesKey(encKey);
  const iv = Buffer.from(ivB64, 'base64');
  const tag = Buffer.from(tagB64, 'base64');
  const data = Buffer.from(dataB64, 'base64');

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
  return decrypted.toString('utf8');
}

export function constantTimeEquals(a: string, b: string): boolean {
  const bufA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const bufB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(bufA, bufB);
}
