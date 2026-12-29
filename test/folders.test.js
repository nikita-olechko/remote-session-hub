import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { listSubfolders } from '../src/agent/folders/list.js';
import { browsableRoots, isValidFolderName, resolveFolder } from '../src/agent/folders/resolve.js';
import { isValidRepoName } from '../src/agent/folders/github.js';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-folders-'));
const roots = [{ label: 'Work', path: tmp }, { label: 'Song', path: path.join(tmp, 'song'), single: true }];

test('only scanned roots can hold new projects', () => {
  const list = browsableRoots(roots);
  assert.equal(list.length, 1);
  assert.equal(list[0].label, 'Work');
});

test('resolves nested folders under the root', () => {
  const [{ id }] = browsableRoots(roots);
  assert.equal(resolveFolder(roots, id, ['a', 'b c']).dir, path.join(tmp, 'a', 'b c'));
  assert.equal(resolveFolder(roots, id, []).dir, path.resolve(tmp));
});

test('rejects unsafe folder names and unknown roots', () => {
  const [{ id }] = browsableRoots(roots);
  for (const bad of ['..', '.git', 'a/b', 'a\b', 'C:', 'con', 'trailing.', '']) {
    assert.equal(isValidFolderName(bad), false, bad);
    assert.throws(() => resolveFolder(roots, id, [bad]));
  }
  assert.throws(() => resolveFolder(roots, 'nope', ['a']), /Unknown project root/);
});

test('lists visible subfolders and marks repos', () => {
  fs.mkdirSync(path.join(tmp, 'b-repo', '.git'), { recursive: true });
  fs.mkdirSync(path.join(tmp, 'a-plain'));
  fs.mkdirSync(path.join(tmp, '.hidden'));
  fs.mkdirSync(path.join(tmp, 'node_modules'));
  fs.writeFileSync(path.join(tmp, 'file.txt'), '');
  assert.deepEqual(listSubfolders(tmp), [{ name: 'a-plain', repo: false }, { name: 'b-repo', repo: true }]);
  assert.deepEqual(listSubfolders(path.join(tmp, 'missing')), []);
});

test('validates GitHub repository names', () => {
  assert.equal(isValidRepoName('my-repo.v2_x'), true);
  for (const bad of ['', '..', 'has space', 'a/b']) assert.equal(isValidRepoName(bad), false, bad);
});
