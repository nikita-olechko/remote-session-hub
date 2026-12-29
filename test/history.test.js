import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { createHistoryStore } from '../src/hub/history/store.js';

const tempFile = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cc-history-')), 'history.json');

test('records and lists prompt history in reverse chronological order', () => {
  const file = tempFile();
  const store = createHistoryStore(file);
  store.record({ prompt: 'first', projectId: 'p1', projectName: 'Proj', machineId: 'm1', machineName: 'Desk', effort: 'high', sessionName: 'sess-1' });
  store.record({ prompt: 'second', projectId: 'p1', projectName: 'Proj', machineId: 'm1', machineName: 'Desk', effort: null, sessionName: null });
  const entries = store.list();
  assert.equal(entries.length, 2);
  assert.equal(entries[0].prompt, 'second');
  assert.equal(entries[1].prompt, 'first');
  assert.equal(entries[1].effort, 'high');
});

test('persists across reloads', () => {
  const file = tempFile();
  const store1 = createHistoryStore(file);
  store1.record({ prompt: 'persist me', projectId: 'p1', projectName: 'P', machineId: 'm1', machineName: 'D' });
  const store2 = createHistoryStore(file);
  assert.equal(store2.list().length, 1);
  assert.equal(store2.list()[0].prompt, 'persist me');
});

test('get and remove work', () => {
  const file = tempFile();
  const store = createHistoryStore(file);
  const entry = store.record({ prompt: 'removable', projectId: 'p1', projectName: 'P', machineId: 'm1', machineName: 'D' });
  assert.equal(store.get(entry.id).prompt, 'removable');
  assert.equal(store.remove(entry.id), true);
  assert.equal(store.get(entry.id), null);
  assert.equal(store.remove(entry.id), false);
});

test('runner records history on successful session tasks', async () => {
  const { startScheduleRunner } = await import('../src/hub/schedules/runner.js');
  const { createScheduleStore } = await import('../src/hub/schedules/store.js');
  const file = tempFile();
  const store = createScheduleStore(file);
  const history = createHistoryStore(tempFile());
  const task = store.create({ ...{ machineId: 'desk', machineName: 'Desk', projectId: 'p1', projectName: 'proj' }, prompt: 'do it', runAt: new Date(Date.now() - 1000).toISOString(), effort: 'high', asap: false, closeExisting: false, carryContext: false, note: null });
  const registry = {
    list: () => [{ id: 'desk', online: true }],
    dispatch: async () => ({ ok: true, message: 'Started', sessionName: 'proj-scheduled' }),
  };
  const runner = startScheduleRunner({ store, registry, usage: null, history });
  runner.tick();
  await new Promise((r) => setImmediate(r));
  assert.equal(store.get(task.id).status, 'sent');
  const entries = history.list();
  assert.equal(entries.length, 1);
  assert.equal(entries[0].prompt, 'do it');
  assert.equal(entries[0].sessionName, 'proj-scheduled');
});

test('runner records failed session tasks so they can be restarted', async () => {
  const { startScheduleRunner } = await import('../src/hub/schedules/runner.js');
  const { createScheduleStore } = await import('../src/hub/schedules/store.js');
  const store = createScheduleStore(tempFile());
  const history = createHistoryStore(tempFile());
  const task = store.create({ machineId: 'desk', machineName: 'Desk', projectId: 'p1', projectName: 'proj', prompt: 'retry me', runAt: new Date(Date.now() - 1000).toISOString(), effort: null, asap: false, closeExisting: false, carryContext: false, note: null });
  const registry = {
    list: () => [{ id: 'desk', online: true }],
    dispatch: async () => ({ ok: false, message: 'Folder busy' }),
  };
  startScheduleRunner({ store, registry, usage: null, history }).tick();
  await new Promise((r) => setImmediate(r));
  assert.equal(store.get(task.id).status, 'failed');
  const [entry] = history.list();
  assert.equal(entry.prompt, 'retry me');
  assert.equal(entry.ok, false);
  assert.equal(entry.message, 'Folder busy');
});
