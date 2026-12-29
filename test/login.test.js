import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { hashPassword } from '../src/hub/auth/password.js';
import { createLoginGuard } from '../src/hub/auth/login-guard.js';
import { clientIp } from '../src/hub/http/respond.js';
import { generateTotp } from '../src/shared/totp.js';

process.env.HOME = process.env.USERPROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-login-'));
const { startHub } = await import('../src/hub/index.js');

const PORT = 7997;
const SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'; // gitleaks:allow (RFC 6238 test vector)
const config = {
  host: '127.0.0.1', port: PORT, sessionSecret: 's', agentToken: 'agent', relays: [],
  passwordHash: hashPassword('owner-pw'), guestPasswordHash: [hashPassword('demo')],
  totpSecret: SECRET, webMfa: true, demoHostname: 'demo.example.test',
};

/** Requests with an explicit Host header, which fetch does not allow. */
const call = (method, url, { host = 'main.example.test', body, cookie } = {}) => new Promise((resolve, reject) => {
  const req = http.request({ host: '127.0.0.1', port: PORT, method, path: url, headers: { host, 'content-type': 'application/json', ...(cookie && { cookie }) } }, (res) => {
    let data = '';
    res.on('data', (c) => { data += c; });
    res.on('end', () => resolve({ status: res.statusCode, cookie: res.headers['set-cookie']?.[0], body: data ? JSON.parse(data) : null }));
  });
  req.on('error', reject);
  req.end(body && JSON.stringify(body));
});

test('owner sign-in needs the password and a fresh authenticator code; guests go to the demo host', async () => {
  const server = await startHub(config);
  try {
    const main = await call('GET', '/api/session');
    assert.deepEqual(main.body, { authenticated: false, mfa: true, demoPassword: null, demoUrl: 'https://demo.example.test/' });
    assert.equal((await call('POST', '/api/login', { body: { password: 'owner-pw' } })).status, 401);
    assert.equal((await call('POST', '/api/login', { body: { password: 'wrong', code: generateTotp(SECRET) } })).status, 401);
    const code = generateTotp(SECRET);
    const ok = await call('POST', '/api/login', { body: { password: 'owner-pw', code } });
    assert.equal(ok.status, 200);
    assert.match(ok.cookie, /^cc_session=/);
    assert.equal((await call('POST', '/api/login', { body: { password: 'owner-pw', code } })).status, 401, 'a code works once');

    const toDemo = await call('POST', '/api/login', { body: { password: 'demo' } });
    assert.equal(toDemo.body.redirect, 'https://demo.example.test/#password=demo');
    assert.equal(toDemo.cookie, undefined);

    const demo = await call('GET', '/api/session', { host: 'demo.example.test' });
    assert.deepEqual(demo.body, { authenticated: false, mfa: false, demoPassword: 'demo', demoUrl: null });
    const guest = await call('POST', '/api/login', { host: 'demo.example.test', body: { password: 'demo' } });
    assert.match(guest.cookie, /^cc_guest=/);
    assert.equal((await call('POST', '/api/login', { host: 'demo.example.test', body: { password: 'owner-pw', code: generateTotp(SECRET) } })).status, 401);
    const owner = ok.cookie.split(';')[0];
    assert.equal((await call('GET', '/api/machines', { host: 'demo.example.test', cookie: owner })).status, 401, 'owner cookies do not work on the demo host');
    assert.equal((await call('GET', '/api/machines', { cookie: guest.cookie.split(';')[0] })).status, 401, 'guest cookies do not work on the main host');
    assert.equal((await call('POST', '/api/agent/poll', { host: 'demo.example.test', body: {} })).status, 404);
  } finally {
    server.close();
    server.closeAllConnections();
  }
});

test('the hub refuses a network-facing host unless allowed', () => {
  assert.throws(() => startHub({ ...config, host: '0.0.0.0' }), /reachable from the network/);
});

test('wrong sign-ins are limited per client and across all clients', () => {
  const guard = createLoginGuard({ perClient: 2, overall: 3 });
  guard.recordFailure('a');
  guard.recordFailure('a');
  assert.ok(guard.isBlocked('a'));
  assert.ok(!guard.isBlocked('b'));
  guard.recordFailure('b');
  assert.ok(guard.isBlocked('c'), 'many addresses together hit the overall limit');
});

test('the Cloudflare visitor header is trusted only from a local tunnel', () => {
  const req = (remoteAddress) => ({ socket: { remoteAddress }, headers: { 'cf-connecting-ip': '203.0.113.9' } });
  assert.equal(clientIp(req('127.0.0.1')), '203.0.113.9');
  assert.equal(clientIp(req('198.51.100.4')), '198.51.100.4');
});
