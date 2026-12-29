import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agentTodoRoutes, todoRoutes } from '../src/hub/routes/todos.js';
import { call, fakeRegistry, hubStores } from './support/hub-fixtures.js';

const desk = (sessions = []) => ({ id: 'desk', name: 'Desk', online: true, projects: [{ id: 'p-conn', name: 'hub-project' }, { id: 'p-nas', name: 'server' }], sessions });
const sender = { sessionId: 's-main', sessionName: 'main session' };

function setup({ machines = [desk([{ id: 's-main', name: 'main session', projectId: 'p-conn', canMessage: true }])], limits } = {}) {
  const registry = fakeRegistry(machines);
  const stores = hubStores(registry, limits);
  const routes = agentTodoRoutes({ ...stores, registry, requireAgent: () => {} });
  const parent = stores.todos.add({ text: 'Back up photos', machineId: 'desk', projectId: 'p-conn', ...sender });
  return { registry, routes, parent, ...stores };
}

test('a task waits on the user, blocks on another task, and reopens', async () => {
  const { routes, parent, todos } = setup();
  const other = todos.add({ text: 'Other', sessionId: 'x' });
  const waiting = (await call(routes, 'POST /api/agent/todos/wait', { id: parent.id, waitingOn: 'a sign-in', ...sender })).body.item;
  assert.equal(waiting.status, 'waiting');
  assert.equal(waiting.waitingOn, 'a sign-in');
  const blocked = (await call(routes, 'POST /api/agent/todos/block', { id: parent.id, on: other.id, ...sender })).body.item;
  assert.deepEqual([blocked.status, blocked.blockedOn, blocked.waitingOn], ['blocked', other.id, null]);
  await assert.rejects(call(routes, 'POST /api/agent/todos/block', { id: parent.id, on: parent.id, ...sender }), /itself/);
  assert.equal((await call(routes, 'POST /api/agent/todos/open', { id: parent.id, ...sender })).body.item.status, 'open');
  const listed = (await call(routes, 'POST /api/agent/todos/list', { all: true })).body.items.map((t) => t.id);
  assert.ok(listed.includes(parent.id));
});

test('a hand-off becomes a task of its own, blocks the sender, and its end wakes the sender', async () => {
  const { routes, parent, todos, inbox, registry } = setup();
  const sent = (await call(routes, 'POST /api/agent/todos/handoff', { project: 'server', message: '[Hand-off h-00000001]\n\nUpgrade photos app', text: 'Upgrade photos app', parentId: parent.id, ref: 'h-00000001', ...sender })).body;
  const child = sent.task;
  assert.equal(child.parentId, parent.id);
  assert.equal(child.rootId, parent.id);
  assert.equal(child.hops, 1);
  assert.equal(child.sessionId, null);
  assert.equal(todos.get(parent.id).status, 'blocked');
  assert.equal(todos.get(parent.id).blockedOn, child.id);
  const relayed = registry.sent.find((s) => s.command.type === 'relay-message').command;
  assert.equal(relayed.projectId, 'p-nas');
  assert.match(relayed.message, new RegExp(`pick ${child.id}`));

  await call(routes, 'POST /api/agent/todos/pick', { id: child.id, sessionId: 's-nas', sessionName: 'server' });
  await call(routes, 'POST /api/agent/todos/done', { id: child.id, sessionId: 's-nas', note: 'Photos app is on 1.130' });
  assert.equal(todos.get(parent.id).status, 'open');
  const [wake] = inbox.pending();
  assert.equal(wake.sessionId, 's-main');
  assert.equal(wake.resumeTask, parent.id);
  assert.match(wake.message, /Photos app is on 1.130/);
});

test('a failed hand-off wakes the waiting task too', async () => {
  const { routes, parent, todos, inbox } = setup();
  const child = (await call(routes, 'POST /api/agent/todos/handoff', { project: 'server', message: 'Do it', parentId: parent.id, ...sender })).body.task;
  await assert.rejects(call(routes, 'POST /api/agent/todos/fail', { id: child.id }), /why/);
  await call(routes, 'POST /api/agent/todos/fail', { id: child.id, note: 'NAS unreachable' });
  assert.equal(todos.get(parent.id).status, 'open');
  assert.match(inbox.pending()[0].message, /failed: NAS unreachable/);
});

test('hand-offs to an offline machine are held, and chains past the caps are refused', async () => {
  const offline = { ...desk(), id: 'lap', name: 'Laptop', online: false, sessions: [] };
  const { routes, parent, inbox, autonomy } = setup({ machines: [offline], limits: { maxHops: 2, maxPerRoot: 5, maxPerHour: 20 } });
  const held = await call(routes, 'POST /api/agent/todos/handoff', { project: 'server', message: 'Later', parentId: parent.id, ...sender });
  assert.equal(held.status, 202);
  assert.equal(inbox.pending()[0].projectId, 'p-nas');

  const child = held.body.task;
  const grandchild = (await call(routes, 'POST /api/agent/todos/handoff', { project: 'server', message: 'Deeper', parentId: child.id })).body.task;
  assert.equal(grandchild.hops, 2);
  await assert.rejects(call(routes, 'POST /api/agent/todos/handoff', { project: 'server', message: 'Too deep', parentId: grandchild.id }), /3 hand-offs deep/);
  assert.match(autonomy.state().lastRefusal.reason, /limit is 2/);

  autonomy.setPaused(true);
  await assert.rejects(call(routes, 'POST /api/agent/todos/handoff', { project: 'server', message: 'Paused' }), /paused/);
});

test('the owner closing a task from the Tasks page wakes what waits on it', async () => {
  const { parent, todos, inbox, links, audit, registry } = setup();
  const child = todos.add({ text: 'Child', parentId: parent.id });
  todos.setStatus(parent.id, 'blocked', null, { blockedOn: child.id });
  const owner = todoRoutes({ todos, registry, requireSession: () => {}, links, audit });
  await assert.rejects(call(owner, 'POST /api/todos/status', { id: child.id, status: 'bogus' }), /Unknown status/);
  await call(owner, 'POST /api/todos/status', { id: child.id, status: 'done' });
  assert.equal(todos.get(parent.id).status, 'open');
  assert.equal(inbox.pending().length, 1);
});

test('picking up a task tells its previous owner when that session still runs', async () => {
  const machines = [desk([{ id: 's-main', name: 'main session', projectId: 'p-conn', canMessage: true }])];
  const { routes, parent, inbox } = setup({ machines });
  await call(routes, 'POST /api/agent/todos/pick', { id: parent.id, sessionId: 's-new', sessionName: 'new one' });
  assert.match(inbox.pending()[0].message, /picked up by session "new one"/);
  assert.equal(inbox.pending()[0].sessionId, 's-main');
});
