import { verifyTotp } from '../../shared/totp.js';

const USED_CODE_MS = 2 * 60 * 1000;

/** Checks authenticator codes against a secret, accepting each code only once. */
export function createCodeChecker() {
  const used = new Map();
  return (secret, code) => {
    const clean = String(code ?? '').replace(/\s/g, '');
    if (!secret || !verifyTotp(secret, clean)) return false;
    const now = Date.now();
    for (const [c, at] of used) if (now - at > USED_CODE_MS) used.delete(c);
    if (used.has(clean)) return false;
    used.set(clean, now);
    return true;
  };
}
