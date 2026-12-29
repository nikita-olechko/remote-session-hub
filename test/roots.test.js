import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { categoryName, groupName, parseFolderSpec, parseRootSpec, serializeRoot } from '../src/agent/projects/roots.js';

test('parses labelled and plain root specs', () => {
  assert.deepEqual(parseRootSpec('Personal=D:\\projects'), { label: 'Personal', path: path.resolve('D:\\projects'), single: false });
  assert.deepEqual(parseRootSpec('D:\\a=b'), { label: null, path: path.resolve('D:\\a=b'), single: false });
  assert.equal(parseRootSpec('/home/me/repos').label, null);
});

test('categories come from the label or the root folder name', () => {
  assert.equal(categoryName({ label: 'Work', path: path.resolve('/x/repos') }), 'Work');
  assert.equal(categoryName({ label: null, path: path.resolve('/x/repos') }), 'repos');
  assert.equal(groupName('.'), '');
  assert.equal(groupName('frontend/wasm-test'), 'frontend/wasm-test');
});

test('folder specs become single-project roots', () => {
  const folder = parseFolderSpec('Personal=D:\\Studio');
  assert.deepEqual(folder, { label: 'Personal', path: path.resolve('D:\\Studio'), single: true });
  assert.deepEqual(serializeRoot(folder), { label: 'Personal', path: path.resolve('D:\\Studio'), single: true });
  assert.equal(serializeRoot(parseRootSpec('/home/me/repos')), path.resolve('/home/me/repos'));
  assert.deepEqual(serializeRoot({ ...folder, name: 'General' }), { label: 'Personal', path: path.resolve('D:\\Studio'), single: true, name: 'General' });
});
