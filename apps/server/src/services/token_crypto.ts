import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

// Scrambles GitHub tokens before they're saved, so a leaked database alone is useless.
// The key lives in the root .env, never in the database.
const KEY = readKey();

// AES-256-GCM: also detects if the saved text was changed
const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const TAG_BYTES = 16;

function readKey(): Buffer {
  const hex = process.env.TOKEN_ENCRYPTION_KEY ?? '';
  if (!/^[0-9a-f]{64}$/i.test(hex)) {
    throw new Error('TOKEN_ENCRYPTION_KEY in the root .env must be 64 hex characters. Make one with: openssl rand -hex 32');
  }
  return Buffer.from(hex, 'hex');
}

// Returns "iv.tag.data". The iv is random, so the same token looks different every time.
export function encryptToken(token: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, KEY, iv, { authTagLength: TAG_BYTES });
  const data = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((part) => part.toString('base64url')).join('.');
}

// Returns null if it can't be read: saved before encryption existed, changed, or made with another key
export function decryptToken(saved: string): string | null {
  const [iv, tag, data] = saved.split('.').map((part) => Buffer.from(part, 'base64url'));
  if (!iv || !tag || !data) return null;

  try {
    const decipher = createDecipheriv(ALGORITHM, KEY, iv, { authTagLength: TAG_BYTES });
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}
