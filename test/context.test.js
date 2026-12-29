import assert from 'node:assert/strict';
import { test } from 'node:test';
import { composeSessionContext } from '../src/agent/context/compose.js';
import { loadContextLibrary } from '../src/agent/context/library.js';
import { summarize } from '../src/agent/context/readme-fallback.js';
import { normalizeRemote } from '../src/agent/projects/git-remote.js';
import { machineId, sessionMachineTag, sessionName } from '../src/agent/projects/identity.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'contexts');

test('normalizeRemote unifies https and ssh forms', () => {
  assert.equal(normalizeRemote('https://github.com/example-org/Forest.git'), 'github.com/example-org/forest');
  assert.equal(normalizeRemote('git@github.com:example-org/forest.git'), 'github.com/example-org/forest');
  assert.equal(normalizeRemote('ssh://git@github.com/example-org/forest'), 'github.com/example-org/forest');
});

test('path-scoped contexts win over remote matches for shared remotes', () => {
  const library = loadContextLibrary(FIXTURES);
  const remote = 'github.com/example-org/landing';
  const web = library.repoContext({ path: 'X:\\repos\\frontend\\web-landing', remote });
  const wasm = library.repoContext({ path: 'X:\\repos\\frontend\\wasm-test\\landing', remote });
  assert.match(web.summary, /example\.com/);
  assert.match(wasm.summary, /feature\/wasm/);
});

test('workspace context applies to every repo of the owner', () => {
  const library = loadContextLibrary(FIXTURES);
  assert.equal(library.workspaceContext({ remote: 'github.com/example-org/anything' }).title, 'Example Org');
  assert.equal(library.workspaceContext({ remote: 'github.com/someone/else' }), null);
});

test('a repo without a remote joins the workspace its context names as owner', () => {
  const library = loadContextLibrary(FIXTURES);
  const site = { remote: null, path: 'D:\\repos\\web\\new-site' };
  assert.equal(library.repoContext(site).owner, 'github.com/example-org');
  assert.equal(library.workspaceContext(site).title, 'Example Org');
  assert.equal(library.workspaceContext({ remote: null, path: 'D:\\elsewhere\\thing' }), null);
});

test('summarize skips headings and badges', () => {
  assert.equal(summarize('# Title\n\n![badge](x)\n\nFirst real paragraph\nspanning lines.'), 'First real paragraph spanning lines.');
});

test('session and machine naming', () => {
  assert.equal(sessionName('forest', 'DESKTOP-1'), 'forest - DESKTOP-1');
  assert.equal(sessionName('forest', 'DESKTOP-1', ' api  fix! '), 'forest - api fix - DESKTOP-1');
  assert.equal(sessionName('forest', 'DESKTOP-1', '!!'), 'forest - DESKTOP-1');
  assert.equal(sessionName('forest', '', 'api'), 'forest - api');
  assert.equal(sessionMachineTag({ machineName: 'DESK', hubUrl: 'http://127.0.0.1:7878' }), '');
  assert.equal(sessionMachineTag({ machineName: 'LAPTOP', hubUrl: 'https://hub.example.com' }), 'LAPTOP');
  assert.equal(sessionMachineTag({ machineName: 'DESK', hubUrl: 'http://localhost:7878', nameWithMachine: true }), 'DESK');
  assert.equal(machineId('Alex\'s MacBook Pro'), 'alex-s-macbook-pro');
});

test('session context tells sessions to hand off other projects\' work', () => {
  const text = composeSessionContext({ name: 'forest', path: '/tmp/forest' }, { machineName: 'DESK', sessionName: 'forest' });
  assert.match(text, /## Tasks/);
  assert.match(text, /## Handing off work for other sessions/);
  assert.match(text, /index\.js" message <project folder>/);
});
