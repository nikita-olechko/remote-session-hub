import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { ensureSidebarCategory, isLabelUrl, labelUrl } from '../src/agent/launch/sidebar-category.js';

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'sidebar-'));

test('label urls end in the category and are recognised', () => {
  assert.equal(labelUrl('finances jan/2027'), 'https://category.invalid/label/finances-jan-2027.git');
  assert.ok(isLabelUrl(labelUrl('x')));
  assert.ok(!isLabelUrl('git@github.com:owner/repo.git'));
});

test('a plain folder becomes a repo that ignores everything, with a label origin', () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'notes.txt'), 'x');
  assert.equal(ensureSidebarCategory(dir, 'support'), 'created');
  assert.equal(git(dir, 'remote', 'get-url', 'origin'), labelUrl('support'));
  assert.equal(git(dir, 'status', '--porcelain'), '');
});

test('a repo without origin gets a label; one with origin is left alone', () => {
  const bare = tmp();
  git(bare, 'init', '-q');
  assert.equal(ensureSidebarCategory(bare, 'lidarr'), 'labelled');
  assert.equal(git(bare, 'remote', 'get-url', 'origin'), labelUrl('lidarr'));

  const real = tmp();
  git(real, 'init', '-q');
  git(real, 'remote', 'add', 'origin', 'git@github.com:owner/real.git');
  assert.equal(ensureSidebarCategory(real, 'other'), 'has-origin');
  assert.equal(git(real, 'config', '--get', 'remote.origin.url'), 'git@github.com:owner/real.git');
});

test('a subfolder of a repo with origin is left alone', () => {
  const real = tmp();
  git(real, 'init', '-q');
  git(real, 'remote', 'add', 'origin', 'git@github.com:owner/real.git');
  const sub = path.join(real, 'sub');
  fs.mkdirSync(sub);
  assert.equal(ensureSidebarCategory(sub, 'sub'), 'has-origin');
  assert.ok(!fs.existsSync(path.join(sub, '.git')));
});

test('label origins are ignored as remotes and can be cleared', async () => {
  const { readOriginRemote } = await import('../src/agent/projects/git-remote.js');
  const { clearSidebarLabel } = await import('../src/agent/launch/sidebar-category.js');
  const dir = tmp();
  ensureSidebarCategory(dir, 'notes');
  assert.equal(readOriginRemote(dir), null);
  assert.ok(clearSidebarLabel(dir));
  assert.equal(execFileSync('git', ['remote'], { cwd: dir, encoding: 'utf8' }).trim(), '');
  fs.writeFileSync(path.join(dir, 'a.txt'), 'x');
  assert.match(git(dir, 'status', '--porcelain'), /a\.txt/);
});

test('an old-format label is rewritten', () => {
  const dir = tmp();
  git(dir, 'init', '-q');
  git(dir, 'remote', 'add', 'origin', 'https://category.invalid/support.git');
  assert.equal(ensureSidebarCategory(dir, 'support'), 'relabelled');
  assert.equal(git(dir, 'remote', 'get-url', 'origin'), labelUrl('support'));
});
