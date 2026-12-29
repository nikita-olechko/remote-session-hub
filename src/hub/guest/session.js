import crypto from 'node:crypto';
import { verifyPassword } from '../auth/password.js';
import { isHttps } from '../http/respond.js';

const COOKIE = 'cc_guest';
const MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

/** Guest tokens use their own key, so they never validate as owner sessions. */
const sign = (exp, secret) => crypto.createHmac('sha256', `guest:${secret}`).update(exp).digest('base64url');

export const normalizeGuestPassword = (password) => (typeof password === 'string' ? password.replace(/\s+/g, '').toLowerCase() : '');

/** Hashes of every guest password; the config holds one hash or a list of them. */
export const guestHashes = (config) => [config.guestPasswordHash].flat().filter(Boolean);

export const isGuestPassword = (password, config) => guestHashes(config)
  .some((hash) => verifyPassword(normalizeGuestPassword(password), hash));

const DEMO_PASSWORD = 'demo';

/** The public demo password, filled in on the sign-in page, or null when it isn't one of the guest passwords. */
export const demoPassword = (config) => (isGuestPassword(DEMO_PASSWORD, config) ? DEMO_PASSWORD : null);

export function issueGuestCookie(req, secret) {
  const exp = String(Date.now() + MAX_AGE_SECONDS * 1000);
  const secure = isHttps(req) ? '; Secure' : '';
  return `${COOKIE}=${exp}.${sign(exp, secret)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${MAX_AGE_SECONDS}${secure}`;
}

export const clearGuestCookie = () => `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`;

export function hasGuestSession(req, secret) {
  const cookie = (req.headers.cookie || '').split(';').map((c) => c.trim()).find((c) => c.startsWith(`${COOKIE}=`));
  const [exp, signature] = cookie ? cookie.slice(COOKIE.length + 1).split('.') : [];
  if (!exp || !signature) return false;
  const expected = Buffer.from(sign(exp, secret));
  const actual = Buffer.from(signature);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual) && Number(exp) > Date.now();
}
