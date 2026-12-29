import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startInboxDeliverer } from '../src/hub/inbox/deliverer.js';
import { startTaskSweep } from '../src/hub/todos/sweep.js';
import { agentInboxRoutes } from '../src/hub/routes/inbox.js';
import { upsertHook } from '../src/cli/commands/install-hook.js';
import { call, fakeRegistry, hubStores } from './support/hub-fixtures.js';

const LATER = Date.now() + 5 * 60 * 1000;
const machine = (sessions, online = true) => ({ id: 'desk', name: 'Desk', online, projects: [{ id: 'p1', name: 'notes' }], sessions });

test('held messages are typed into terminal sessions and left for the hook when there is no terminal', async () => {
  const registry = fakeRegistry([machine([{ id: 's-term', name: 'term', canMessage: true }, { id: 's-phone', name: 'phone', canMessage: false }])]);
  const stores = hubStores(registry);
  const typed = stores.inbox.add({ sessionId: 's-term', message: 'hello' });
  const held = stores.inbox.add({ sessionId: 's-phone', message: 'for the phone' });
  const deliverer = startInboxDeliverer({ ...stores, registry });
  await deliverer.tick(LATER);
  assert.equal(registry.sent.length, 1);
  assert.deepEqual(registry.sent[0].command, { type: 'send-message', sessionId: 's-term', message: 'hello' });
  assert.equal(stores.inbox.get(typed.id).status, 'delivered');
  assert.equal(stores.inbox.get(held.id).status, 'pending');

  const routes = agentInboxRoutes({ ...stores, registry, requireAgent: () => {} });
  const taken = (await call(routes, 'POST /api/agent/inbox/take', { sessionId: 's-phone', via: 'turn' })).body.items;
  assert.deepEqual(taken.map((m) => m.message), ['for the phone']);
  assert.equal(stores.inbox.get(held.id).via, 'turn');
});

test('a message for an ended session reopens its task, and one for a project starts a session there', async () => {
  const registry = fakeRegistry([machine([])]);
  const stores = hubStores(registry);
  const task = stores.todos.add({ text: 'Resume me', machineId: 'desk', projectId: 'p1', sessionId: 's-gone' });
  stores.inbox.add({ sessionId: 's-gone', machineId: 'desk', projectId: 'p1', message: 'Task x done', resumeTask: task.id });
  stores.inbox.add({ machineId: 'desk', projectId: 'p1', message: 'Queued while offline' });
  const deliverer = startInboxDeliverer({ ...stores, registry });
  await deliverer.tick(Date.now());
  assert.equal(registry.sent.length, 1, 'a just-queued message for a session waits a minute in case it is restarting');
  await deliverer.tick(LATER);
  const types = registry.sent.map((s) => s.command.type).sort();
  assert.deepEqual(types, ['relay-message', 'resume-task']);
  assert.equal(registry.sent.find((s) => s.command.type === 'resume-task').command.message, 'Task x done');
});

test('the kill switch pauses delivery, and failing messages are given up after their tries', async () => {
  const registry = fakeRegistry([machine([{ id: 's1', name: 'one', canMessage: true }])], () => ({ ok: false, message: 'nope' }));
  const stores = hubStores(registry);
  const m = stores.inbox.add({ sessionId: 's1', message: 'x' });
  const deliverer = startInboxDeliverer({ ...stores, registry });
  stores.autonomy.setPaused(true);
  await deliverer.tick(LATER);
  assert.equal(registry.sent.length, 0);
  stores.autonomy.setPaused(false);
  for (let i = 0; i < 20; i += 1) await deliverer.tick(LATER);
  assert.equal(stores.inbox.get(m.id).status, 'failed');
});

test('an orphaned hand-off is resumed once, then failed, which wakes its waiter', async () => {
  const registry = fakeRegistry([machine([{ id: 's-main', name: 'main', canMessage: true }])]);
  const stores = hubStores(registry);
  const parent = stores.todos.add({ text: 'Parent', sessionId: 's-main', machineId: 'desk', projectId: 'p1' });
  const child = stores.todos.add({ text: 'Child', parentId: parent.id, rootId: parent.id, machineId: 'desk', projectId: 'p1' });
  stores.todos.setStatus(parent.id, 'blocked', null, { blockedOn: child.id });
  const sweep = startTaskSweep({ ...stores, registry });
  assert.deepEqual(await sweep.tick(Date.now()), [], 'fresh tasks are left alone');
  const later = Date.now() + 31 * 60 * 1000;
  assert.deepEqual((await sweep.tick(later)).map((h) => h.action), ['new']);
  assert.equal(registry.sent[0].command.type, 'resume-task');
  assert.deepEqual((await sweep.tick(later + 31 * 60 * 1000)).map((h) => h.action), ['failed']);
  assert.equal(stores.todos.get(child.id).status, 'failed');
  assert.equal(stores.todos.get(parent.id).status, 'open');
  assert.equal(stores.inbox.pending()[0].resumeTask, parent.id);
});

test('hooks are installed once each, keeping other hooks', () => {
  const settings = { hooks: { Stop: [{ hooks: [{ type: 'command', command: 'other' }] }] } };
  assert.equal(upsertHook(settings, { event: 'Stop', script: 'stop-nudge.js', timeout: 8 }), 'installed');
  assert.equal(upsertHook(settings, { event: 'Stop', script: 'stop-nudge.js', timeout: 8 }), 'updated');
  assert.equal(settings.hooks.Stop.length, 2);
  upsertHook(settings, { event: 'PreToolUse', script: 'gate.js', timeout: 8, matcher: 'Bash' });
  assert.equal(settings.hooks.PreToolUse[0].matcher, 'Bash');
});
