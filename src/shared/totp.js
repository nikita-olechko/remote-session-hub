import crypto from 'node:crypto';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const STEP_SECONDS = 30;
const DIGITS = 6;

function base32Encode(buffer) {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(text) {
  const clean = text.toUpperCase().replace(/[\s=-]/g, '');
  let bits = 0;
  let value = 0;
  const bytes = [];
  for (const char of clean) {
    const index = ALPHABET.indexOf(char);
    if (index === -1) throw new Error('Invalid base32 secret');
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function randomBase32Secret(bytes = 20) {
  return base32Encode(crypto.randomBytes(bytes));
}

/** RFC 6238 code (HMAC-SHA1, 30 s step, 6 digits) for `time` in ms. */
export function generateTotp(secret, time = Date.now()) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(time / 1000 / STEP_SECONDS)));
  const hmac = crypto.createHmac('sha1', base32Decode(secret)).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 0xf;
  const code = (hmac.readUInt32BE(offset) & 0x7fffffff) % 10 ** DIGITS;
  return String(code).padStart(DIGITS, '0');
}

/** Accepts the code for the current step or up to `window` steps either side. */
export function verifyTotp(secret, token, { window = 1, time = Date.now() } = {}) {
  const code = String(token ?? '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(code)) return false;
  let match = false;
  for (let step = -window; step <= window; step++) {
    const expected = generateTotp(secret, time + step * STEP_SECONDS * 1000);
    match = crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(code)) || match;
  }
  return match;
}

/** otpauth:// URI for authenticator apps (QR code or manual entry). */
export function otpauthUri(secret, { issuer, account }) {
  const label = encodeURIComponent(`${issuer}:${account}`);
  const params = new URLSearchParams({ secret, issuer, algorithm: 'SHA1', digits: String(DIGITS), period: String(STEP_SECONDS) });
  return `otpauth://totp/${label}?${params}`;
}
