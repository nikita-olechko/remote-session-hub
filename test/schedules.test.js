import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { startScheduleRunner } from '../src/hub/schedules/runner.js';
import { createScheduleStore, parseTaskInput } from '../src/hub/schedules/store.js';
import { asapRunAt, createUsageMonitor } from '../src/hub/schedules/usage-monitor.js';

const tempFile = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cc-schedules-')), 'schedules.json');
const target = { machineId: 'desk', machineName: 'Desk', projectId: 'p1', projectName: 'proj' };

test('task input is validated', () => {
  assert.deepEqual(parseTaskInput({ prompt: ' hi ', runAt: '2026-10-27T12:00:00Z', effort: 'high' }),
    { kind: 'session', prompt: 'hi', runAt: '2026-10-27T12:00:00.000Z', effort: 'high', asap: false, closeExisting: false, carryContext: false, label: null, attachments: [] });
  assert.deepEqual(parseTaskInput({ kind: 'message', prompt: 'go on', runAt: '2026-10-27T12:00:00Z', effort: 'high', closeExisting: true }),
    { kind: 'message', prompt: 'go on', runAt: '2026-10-27T12:00:00.000Z', asap: false, effort: null, closeExisting: false, carryContext: false, label: null, attachments: [] });
  assert.equal(parseTaskInput({ prompt: 'hi', runAt: '2026-10-27T12:00:00Z', carryContext: true }).carryContext, false);
  assert.equal(parseTaskInput({ prompt: 'hi', runAt: '2026-10-27T12:00:00Z', closeExisting: true, carryContext: true }).carryContext, true);
  assert.equal(parseTaskInput({ prompt: 'hi', runAt: '2026-10-27T12:00:00Z' }).effort, null);
  assert.equal(parseTaskInput({ prompt: 'hi', runAt: '2026-10-27T12:00:00Z', label: '  nightly  ' }).label, 'nightly');
  assert.equal(parseTaskInput({ kind: 'message', prompt: 'hi', runAt: '2026-10-27T12:00:00Z', label: 'x' }).label, null);
  assert.throws(() => parseTaskInput({ prompt: '', runAt: '2026-10-27T12:00:00Z' }), /prompt/);
  assert.throws(() => parseTaskInput({ prompt: 'hi', runAt: 'soon' }), /time/);
  assert.throws(() => parseTaskInput({ prompt: 'hi', runAt: '2026-10-27T12:00:00Z', effort: 'huge' }), /Effort/);
});

test('tasks persist, come due, and interrupted starts fail on reload', () => {
  const file = tempFile();
  const store = createScheduleStore(file);
  const past = store.create({ ...target, prompt: 'a', runAt: new Date(Date.now() - 1000).toISOString(), effort: null });
  store.create({ ...target, prompt: 'b', runAt: new Date(Date.now() + 3_600_000).toISOString(), effort: 'low' });
  assert.deepEqual(store.due().map((t) => t.id), [past.id]);

  store.update(past.id, { status: 'starting' });
  const reloaded = createScheduleStore(file);
  assert.equal(reloaded.list().length, 2);
  assert.equal(reloaded.get(past.id).status, 'failed');
  assert.equal(reloaded.due().length, 0);
  assert.equal(reloaded.remove(past.id), true);
  assert.equal(reloaded.remove(past.id), false);
});

test('due tasks wait for an offline machine and are sent once it is online', async () => {
  const store = createScheduleStore(tempFile());
  const task = store.create({ ...target, prompt: 'go', runAt: new Date(Date.now() - 1000).toISOString(), effort: 'max' });
  const sent = [];
  const registry = {
    online: false,
    list() { return [{ id: 'desk', online: this.online }]; },
    async dispatch(machineId, command) {
      sent.push(command);
      return { ok: true, message: 'Started', sessionName: 'proj scheduled - Desk' };
    },
  };
  const runner = startScheduleRunner({ store, registry, usage: null });

  await runner.tick();
  assert.equal(store.get(task.id).status, 'scheduled');
  assert.match(store.get(task.id).note, /Waiting/);

  registry.online = true;
  runner.tick();
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(sent, [{ type: 'run-prompt', projectId: 'p1', prompt: 'go', effort: 'max', closeExisting: false, carryContext: false, label: null, attachments: [] }]);
  assert.equal(store.get(task.id).status, 'sent');
  assert.equal(store.get(task.id).result.sessionName, 'proj scheduled - Desk');
});

test('ASAP tasks wait for usage and track the estimated time', async () => {
  const store = createScheduleStore(tempFile());
  const resetsAt = new Date(Date.now() + 2 * 3_600_000);
  const task = store.create({ ...target, prompt: 'asap', runAt: new Date().toISOString(), effort: null, asap: true });
  let current = { available: false, availableAt: resetsAt };
  const sent = [];
  const registry = {
    list: () => [{ id: 'desk', online: true }],
    dispatch: async (machineId, command) => { sent.push(command); return { ok: true, message: 'Started' }; },
  };
  const runner = startScheduleRunner({ store, registry, usage: { get: async () => current } });

  await runner.tick();
  assert.equal(sent.length, 0);
  assert.equal(store.get(task.id).runAt, resetsAt.toISOString());
  assert.match(store.get(task.id).note, /usage/);

  current = { available: true };
  await runner.tick();
  await new Promise((r) => setImmediate(r));
  assert.equal(sent.length, 1);
  assert.equal(store.get(task.id).status, 'sent');
});

test('usage is fetched at most once per interval, and failures count as unknown', async () => {
  let calls = 0;
  const monitor = createUsageMonitor({ fetch: async () => { calls++; throw new Error('offline'); } });
  assert.deepEqual(await monitor.get(), { error: 'offline' });
  await monitor.get();
  assert.equal(calls, 1);
  assert.ok(Math.abs(asapRunAt({ error: 'offline' }) - Date.now()) < 1000);
});

test('message tasks are typed into their session and retried while it is waiting on a prompt', async () => {
  const store = createScheduleStore(tempFile());
  const task = store.create({ ...target, sessionId: 's1', sessionName: 'proj-1', kind: 'message', prompt: 'continue', runAt: new Date(Date.now() - 1000).toISOString(), effort: null });
  const sent = [];
  let reply = { ok: false, retry: true, message: 'Waiting for the session to finish: permission prompt' };
  const registry = {
    list: () => [{ id: 'desk', online: true }],
    dispatch: async (machineId, command) => { sent.push(command); return reply; },
  };
  const runner = startScheduleRunner({ store, registry, usage: null });

  runner.tick();
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(sent[0], { type: 'send-message', sessionId: 's1', message: 'continue', attachments: [] });
  assert.equal(store.get(task.id).status, 'scheduled');
  assert.match(store.get(task.id).note, /permission prompt/);

  reply = { ok: true, message: 'Sent to "proj-1"', sessionName: 'proj-1' };
  runner.tick();
  await new Promise((r) => setImmediate(r));
  assert.equal(store.get(task.id).status, 'sent');
});

test('task images are validated and limited', () => {
  const base = { prompt: 'hi', runAt: '2026-10-27T12:00:00Z' };
  const id = 'a'.repeat(32);
  assert.deepEqual(parseTaskInput({ ...base, attachments: [id] }).attachments, [id]);
  assert.throws(() => parseTaskInput({ ...base, attachments: ['../etc'] }), /Invalid images/);
  assert.throws(() => parseTaskInput({ ...base, attachments: Array(7).fill(id) }), /Up to 6/);
});
