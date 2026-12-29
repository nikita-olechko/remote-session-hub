import crypto from 'node:crypto';
import { isHttps } from '../http/respond.js';

const COOKIE = 'cc_session';
const MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

function sign(payload, secret) {
  return crypto.createHmac('sha256', secret).update(payload).digest('base64url');
}

export function issueSessionCookie(req, secret) {
  const payload = Buffer.from(JSON.stringify({ exp: Date.now() + MAX_AGE_SECONDS * 1000 })).toString('base64url');
  const token = `${payload}.${sign(payload, secret)}`;
  const secure = isHttps(req) ? '; Secure' : '';
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${MAX_AGE_SECONDS}${secure}`;
}

export function clearSessionCookie() {
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`;
}

export function hasValidSession(req, secret) {
  const cookie = (req.headers.cookie || '').split(';').map((c) => c.trim()).find((c) => c.startsWith(`${COOKIE}=`));
  if (!cookie) return false;
  const [payload, signature] = cookie.slice(COOKIE.length + 1).split('.');
  if (!payload || !signature) return false;
  const expected = sign(payload, secret);
  if (expected.length !== signature.length || !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature))) {
    return false;
  }
  try {
    return JSON.parse(Buffer.from(payload, 'base64url').toString()).exp > Date.now();
  } catch {
    return false;
  }
}
