import { createHmac, timingSafeEqual } from 'node:crypto';

// GitHub signs every webhook with the secret both sides know:
//   X-Hub-Signature-256: sha256=<HMAC-SHA256 of the raw body, in hex>
// Anyone can send a POST to the webhook URL, so a request without a matching signature is rejected.
export function isValidSignature(rawBody: Buffer, header: string | undefined, secret: string): boolean {
  if (!header?.startsWith('sha256=')) return false;

  const expected = Buffer.from(`sha256=${createHmac('sha256', secret).update(rawBody).digest('hex')}`);
  const received = Buffer.from(header);

  // timingSafeEqual takes the same time whatever the input, so the signature can't be guessed byte by byte.
  // It throws on different lengths, so check that first.
  return expected.length === received.length && timingSafeEqual(expected, received);
}
