import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MASK, firstWord, maskNames } from '../src/hub/guest/mask.js';
import { guestHistory, guestMachines, guestTasks, scrub } from '../src/hub/guest/redact.js';

test('scrub removes paths, addresses and emails', () => {
  assert.equal(scrub('Notes for the NAS (10.0.0.2:81) in D:\\Alex\\notes and ~/code, mail a@b.com'),
    'Notes for the NAS ([address]) in [path] and [path], mail [email]');
  assert.equal(scrub('/home/me/x.txt and C:/Users/me'), '[path] and [path]');
});

test('machines keep projects and sessions without folders or links', () => {
  const [m] = guestMachines([{
    id: 'desk', name: 'desk', online: true, lastSeen: 1, roots: [{ id: 'r', label: 'Work', path: 'D:\\work' }],
    projects: [{ id: 'p', name: 'nas', category: 'Personal', group: '', relativePath: 'nas', summary: 'Box at 10.0.0.2', curated: true, extra: 'x' }],
    sessions: [{ id: 's', name: 'nas - desk', projectId: 'p', projectName: 'nas', cwd: 'D:\\nas', status: 'idle', url: 'https://claude.ai/code/abc', canMessage: true }],
  }]);
  assert.deepEqual(m.roots, []);
  assert.equal(m.projects[0].summary, MASK);
  assert.equal(m.projects[0].extra, undefined);
  assert.equal(m.sessions[0].cwd, null);
  assert.equal(m.sessions[0].url, null);
  assert.equal(m.sessions[0].canMessage, false);
  assert.equal(m.sessions[0].name, `nas ${MASK}`);
});

test('tasks and history hide prompts and attachments', () => {
  const [t] = guestTasks([{ id: 't', prompt: 'secret', attachments: [{ id: 'a' }], result: { message: 'D:\\x' }, label: 'run it', projectName: 'p' }], [{ projects: [{ name: 'p' }] }]);
  assert.equal(t.label, `run ${MASK}`);
  assert.equal(t.projectName, 'p');
  assert.equal(t.prompt, 'Prompt hidden in the demo');
  assert.deepEqual(t.attachments, []);
  assert.equal(t.result, null);
  const [h] = guestHistory([{ id: 'h', prompt: 'secret', attachments: [{ id: 'a' }], ok: false, projectName: 'Acme', sessionName: 'Acme r01', message: 'Failed in C:\\repo' }], []);
  assert.equal(h.projectName, MASK);
  assert.equal(h.sessionName, MASK);
  assert.equal(h.prompt, 'Prompt hidden in the demo');
  assert.equal(h.message, 'Failed to start');
});

test('names keep one word, skipping one that repeats the group', () => {
  assert.equal(firstWord('remote-session-hub'), `remote ${MASK}`);
  assert.equal(firstWord('tradebot'), 'tradebot');
  assert.equal(firstWord('app-chatvox-discord', 'app'), `chatvox ${MASK}`);
  assert.equal(firstWord('demo-alice', 'demo'), 'alice');
});

test('job applications are masked in full, wherever the session runs', () => {
  const projects = [{ name: 'General' }, { name: 'resume' }];
  const hidden = { projectName: MASK, name: MASK };
  assert.deepEqual(maskNames({ projectName: 'Acme', name: 'Acme Backend' }, projects), hidden);
  assert.deepEqual(maskNames({ projectName: 'General', name: 'Acme auto-apply r01' }, projects), hidden);
  assert.deepEqual(maskNames({ projectName: 'General', name: 'Gifts for Sam' }, projects), { projectName: 'General', name: `Gifts ${MASK}` });
});
