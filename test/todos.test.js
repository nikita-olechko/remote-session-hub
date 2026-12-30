import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import { composeTaskPrompt } from '../src/agent/tasks/prompt.js';
import { agentTodoRoutes, todoRoutes } from '../src/hub/routes/todos.js';
import { createTodoStore } from '../src/hub/todos/store.js';

const tempFile = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cc-todos-')), 'todos.json');
const base = { machineId: 'desk', machineName: 'Desk', projectId: 'p1', projectName: 'studio', sessionId: 's1', sessionName: 'studio - Desk' };

test('tasks are added, finished, reopened, removed and persisted', () => {
  const file = tempFile();
  const store = createTodoStore(file);
  const item = store.add({ ...base, text: '  Add   docs to Studio ' });
  assert.equal(item.text, 'Add docs to Studio');
  assert.equal(item.status, 'open');
  assert.equal(store.setStatus(item.id.slice(0, 4), 'done').status, 'done');
  assert.ok(createTodoStore(file).get(item.id).doneAt);
  assert.equal(store.setStatus(item.id, 'open').doneAt, null);
  assert.equal(store.remove(item.id), true);
  assert.equal(createTodoStore(file).list().length, 0);
});

test('empty text and short or missing ids are refused', () => {
  const store = createTodoStore(tempFile());
  assert.throws(() => store.add({ ...base, text: '   ' }));
  store.add({ ...base, text: 'Fix login' });
  assert.equal(store.get(''), null);
  assert.equal(store.get('ab'), null);
  assert.equal(store.setStatus(undefined, 'done'), null);
});

function call(routes, route, body, headers = {}) {
  const req = Readable.from([Buffer.from(JSON.stringify(body))]);
  req.headers = { 'content-type': 'application/json', 'x-machine-id': 'desk', ...headers };
  const res = { status: 0, body: null, writeHead(status) { this.status = status; }, end(data) { this.body = JSON.parse(data); } };
  return routes[route](req, res).then(() => res);
}

test('a session lists and finishes only its own tasks', async () => {
  const store = createTodoStore(tempFile());
  const routes = agentTodoRoutes({ todos: store, registry: { list: () => [{ id: 'desk', name: 'Desk' }] }, requireAgent: () => {} });
  const mine = (await call(routes, 'POST /api/agent/todos/add', { ...base, text: 'Mine' })).body.item;
  const theirs = (await call(routes, 'POST /api/agent/todos/add', { ...base, sessionId: 's2', text: 'Theirs' })).body.item;
  assert.equal(mine.machineName, 'Desk');

  assert.deepEqual((await call(routes, 'POST /api/agent/todos/list', { sessionId: 's1' })).body.items.map((t) => t.text), ['Mine']);
  assert.equal((await call(routes, 'POST /api/agent/todos/list', { sessionId: 's1', all: true })).body.items.length, 2);
  await assert.rejects(call(routes, 'POST /api/agent/todos/done', { id: theirs.id, sessionId: 's1' }), /task pick/);
  assert.equal((await call(routes, 'POST /api/agent/todos/done', { id: mine.id, sessionId: 's1' })).body.item.status, 'done');
});

test('progress notes are kept, capped and added on completion', () => {
  const store = createTodoStore(tempFile());
  const item = store.add({ ...base, text: 'Write docs' });
  assert.deepEqual(item.notes, []);
  assert.throws(() => store.addNote(item.id, '  '), /Write the note/);
  for (let i = 0; i < 45; i += 1) store.addNote(item.id, `step ${i}`);
  assert.equal(store.get(item.id).notes.length, 40);
  assert.equal(store.get(item.id).notes[0].text, 'step 0', 'the first note, the original ask, is kept');
  assert.equal(store.get(item.id).notes[1].text, 'step 6');
  const done = store.setStatus(item.id, 'done', 'Shipped');
  assert.equal(done.notes.at(-1).text, 'Shipped');
});

test('another session picks a task up, reopening it, and can then note and finish it', async () => {
  const store = createTodoStore(tempFile());
  const routes = agentTodoRoutes({ todos: store, registry: { list: () => [] }, requireAgent: () => {} });
  const item = store.add({ ...base, text: 'Old work' });
  store.setStatus(item.id, 'done');
  await assert.rejects(call(routes, 'POST /api/agent/todos/note', { id: item.id, sessionId: 's2', note: 'x' }), /belongs to session/);
  const picked = (await call(routes, 'POST /api/agent/todos/pick', { id: item.id, sessionId: 's2', sessionName: 'new' })).body.item;
  assert.equal(picked.sessionId, 's2');
  assert.equal(picked.status, 'open');
  assert.equal((await call(routes, 'POST /api/agent/todos/note', { id: item.id, sessionId: 's2', note: 'Halfway' })).body.item.notes[0].text, 'Halfway');
  assert.equal((await call(routes, 'POST /api/agent/todos/done', { id: item.id, sessionId: 's2', note: 'Finished' })).body.item.status, 'done');
});

test('resuming a task dispatches it to its online machine', async () => {
  const store = createTodoStore(tempFile());
  const sent = [];
  const machines = [{ id: 'desk', name: 'Desk', online: true }];
  const registry = { list: () => machines, dispatch: async (id, command) => { sent.push({ id, command }); return { ok: true, message: 'Started' }; } };
  const routes = todoRoutes({ todos: store, registry, requireSession: () => {} });
  const item = store.add({ ...base, text: 'Resume me', cwd: 'D:/work' });
  store.addNote(item.id, 'Left off at step 2');

  await assert.rejects(call(routes, 'POST /api/todos/resume', { id: item.id, mode: 'bogus' }), /Unknown resume mode/);
  assert.equal((await call(routes, 'POST /api/todos/resume', { id: item.id, mode: 'resume' })).status, 200);
  assert.equal(sent[0].id, 'desk');
  assert.equal(sent[0].command.type, 'resume-task');
  assert.equal(sent[0].command.task.sessionId, 's1');
  assert.equal(sent[0].command.task.notes[0].text, 'Left off at step 2');

  machines[0].online = false;
  await assert.rejects(call(routes, 'POST /api/todos/resume', { id: item.id, mode: 'new' }), /offline/);
});

test('a fresh task session is told the notes and to pick the task up', () => {
  const task = { id: 'abcd1234', text: 'Fix login', sessionName: 'web-1', notes: [{ at: '2026-12-01T10:00:00.000Z', text: 'Found the bug' }] };
  const fresh = composeTaskPrompt(task, { resumed: false, transcript: 'C:/t.jsonl' }, 'task');
  assert.match(fresh, /Found the bug/);
  assert.match(fresh, /C:\/t\.jsonl/);
  assert.match(fresh, /`task pick abcd1234`/);
  const resumed = composeTaskPrompt(task, { resumed: true, transcript: 'C:/t.jsonl' }, 'task');
  assert.doesNotMatch(resumed, /Found the bug/);
  assert.match(resumed, /where you left off/);
});

test('a session deletes its own task, but not one others are blocked on', async () => {
  const store = createTodoStore(tempFile());
  const routes = agentTodoRoutes({ todos: store, requireAgent: () => {} });
  const dropped = store.add({ ...base, text: 'Dropped idea' });
  const parent = store.add({ ...base, text: 'Parent' });
  const child = store.add({ ...base, text: 'Child' });
  store.setStatus(parent.id, 'blocked', null, { blockedOn: child.id });
  await assert.rejects(call(routes, 'POST /api/agent/todos/delete', { id: dropped.id, sessionId: 'other' }), /task pick/);
  assert.equal((await call(routes, 'POST /api/agent/todos/delete', { id: dropped.id, sessionId: 's1', note: 'Cancelled' })).body.item.text, 'Dropped idea');
  assert.equal(store.get(dropped.id), null);
  await assert.rejects(call(routes, 'POST /api/agent/todos/delete', { id: child.id, sessionId: 's1' }), /blocked on/);
});
