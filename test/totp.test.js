import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generateTotp, otpauthUri, randomBase32Secret, verifyTotp } from '../src/shared/totp.js';

// RFC 6238 appendix B SHA1 seed "12345678901234567890" in base32.
const RFC_SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'; // gitleaks:allow (RFC 6238 test vector)

test('matches the RFC 6238 SHA1 test vectors (last six digits)', () => {
  assert.equal(generateTotp(RFC_SECRET, 59_000), '287082');
  assert.equal(generateTotp(RFC_SECRET, 1_111_111_109_000), '081804');
  assert.equal(generateTotp(RFC_SECRET, 1_234_567_890_000), '005924');
  assert.equal(generateTotp(RFC_SECRET, 20_000_000_000_000), '353130');
});

test('generated codes verify for a random secret', () => {
  const secret = randomBase32Secret();
  assert.match(secret, /^[A-Z2-7]{32}$/);
  const time = 1_700_000_000_000;
  assert.equal(verifyTotp(secret, generateTotp(secret, time), { time }), true);
});

test('accepts codes within the window and rejects older ones', () => {
  const time = 1_111_111_109_000;
  const previous = generateTotp(RFC_SECRET, time - 30_000);
  const next = generateTotp(RFC_SECRET, time + 30_000);
  const stale = generateTotp(RFC_SECRET, time - 90_000);
  assert.equal(verifyTotp(RFC_SECRET, previous, { time }), true);
  assert.equal(verifyTotp(RFC_SECRET, next, { time }), true);
  assert.equal(verifyTotp(RFC_SECRET, previous, { time, window: 0 }), false);
  assert.equal(verifyTotp(RFC_SECRET, stale, { time }), false);
  assert.equal(verifyTotp(RFC_SECRET, stale, { time, window: 3 }), true);
});

test('rejects bad tokens', () => {
  const secret = randomBase32Secret();
  const time = 1_700_000_000_000;
  const good = generateTotp(secret, time);
  const wrong = String((Number(good) + 1) % 1_000_000).padStart(6, '0');
  assert.equal(verifyTotp(secret, wrong, { time, window: 0 }), false);
  for (const bad of ['', '12345', '1234567', 'abcdef', null, undefined]) assert.equal(verifyTotp(secret, bad, { time }), false);
});

test('otpauth URI carries the secret and issuer', () => {
  const uri = otpauthUri('ABC234', { issuer: 'remote-session-hub', account: 'hub' });
  assert.ok(uri.startsWith('otpauth://totp/remote-session-hub%3Ahub?'));
  const params = new URL(uri).searchParams;
  assert.equal(params.get('secret'), 'ABC234');
  assert.equal(params.get('issuer'), 'remote-session-hub');
  assert.equal(params.get('period'), '30');
});
