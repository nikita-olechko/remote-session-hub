import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { hashPassword } from '../src/hub/auth/password.js';
import { issueSessionCookie } from '../src/hub/auth/session.js';
import { demoPassword, isGuestPassword } from '../src/hub/guest/session.js';

// The hub must not read or write the real schedules and history.
process.env.HOME = process.env.USERPROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-guest-'));
const { startHub } = await import('../src/hub/index.js');
const { paths } = await import('../src/shared/paths.js');

const PORT = 7998;
const config = {
  host: '127.0.0.1', port: PORT, webMfa: false, sessionSecret: 'test-secret', agentToken: 'agent', relays: [],
  passwordHash: hashPassword('owner-test'), guestPasswordHash: [hashPassword('guesttest'), hashPassword('demo')],
};
const ACTIONS = [
  'launch', 'folders', 'projects/new', 'schedules', 'schedules/update', 'schedules/delete',
  'history/reschedule', 'history/delete', 'attachments',
];

const call = (method, path, cookie, body) => fetch(`http://127.0.0.1:${PORT}${path}`, {
  method, headers: { 'content-type': 'application/json', ...(cookie && { cookie }) }, body: body && JSON.stringify(body),
});

test('a single stored guest hash still works, and none refuses every guest', () => {
  assert.ok(isGuestPassword('Guest Test', { guestPasswordHash: hashPassword('guesttest') }));
  assert.ok(!isGuestPassword('demo', { guestPasswordHash: hashPassword('guesttest') }));
  assert.ok(!isGuestPassword('demo', { guestPasswordHash: null }));
  assert.equal(demoPassword({ guestPasswordHash: hashPassword('guesttest') }), null);
});

test('guests see the real (redacted) data and every action is refused', async () => {
  assert.ok(paths.schedules.startsWith(os.tmpdir()));
  const server = await startHub(config);
  try {
    assert.deepEqual(await (await call('GET', '/api/session')).json(), { authenticated: false, mfa: false, demoPassword: 'demo', demoUrl: null });
    const login = await call('POST', '/api/login', null, { password: 'Guest Test' });
    const guest = login.headers.get('set-cookie').split(';')[0];
    assert.match(guest, /^cc_guest=/);
    const second = await call('POST', '/api/login', null, { password: 'demo' });
    assert.match(second.headers.get('set-cookie'), /^cc_guest=/);
    const { machines } = await (await call('GET', '/api/machines', guest)).json();
    assert.deepEqual(machines, []);
    const scripts = await (await call('GET', '/api/scripts', guest)).json();
    assert.ok(scripts.machines[0].items.length > 0);
    assert.match(scripts.notice, /^Sample scripts/);
    for (const action of ACTIONS) assert.equal((await call('POST', `/api/${action}`, guest, {})).status, 403, action);
    assert.equal((await call('GET', '/api/attachment?id=x', guest)).status, 403);
    assert.equal((await call('POST', '/api/agent/poll', guest, {})).status, 401);
    assert.equal((await call('POST', '/api/relay/message', guest, {})).status, 401);

    const forged = guest.replace('cc_guest', 'cc_session');
    assert.equal((await call('GET', '/api/machines', forged)).status, 401);
    const owner = issueSessionCookie({ headers: {} }, config.sessionSecret).split(';')[0];
    assert.deepEqual(await (await call('GET', '/api/machines', `${owner}; ${guest}`)).json(), { machines: [] });

    for (let i = 0; i < 8; i++) {
      await call('POST', '/api/login', null, { password: 'no' });
      await call('POST', '/api/login', null, { password: 'guesttest' });
    }
    assert.equal((await call('POST', '/api/login', null, { password: 'owner-test' })).status, 429);
  } finally {
    server.close();
    server.closeAllConnections();
  }
});
