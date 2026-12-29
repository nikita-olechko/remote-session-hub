import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hashPassword, safeEqual, verifyPassword } from '../src/hub/auth/password.js';
import { hasValidSession, issueSessionCookie } from '../src/hub/auth/session.js';

const request = (cookie = '') => ({ headers: { cookie } });

test('password hashes verify only the original password', () => {
  const stored = hashPassword('correct horse');
  assert.equal(verifyPassword('correct horse', stored), true);
  assert.equal(verifyPassword('wrong', stored), false);
  assert.equal(verifyPassword(undefined, stored), false);
});

test('session cookies are bound to the secret', () => {
  const cookie = issueSessionCookie(request(), 'secret-a').split(';')[0];
  assert.equal(hasValidSession(request(cookie), 'secret-a'), true);
  assert.equal(hasValidSession(request(cookie), 'secret-b'), false);
  assert.equal(hasValidSession(request('cc_session=forged.sig'), 'secret-a'), false);
});

test('safeEqual compares tokens', () => {
  assert.equal(safeEqual('abc', 'abc'), true);
  assert.equal(safeEqual('abc', 'abd'), false);
  assert.equal(safeEqual(undefined, 'abc'), false);
});
