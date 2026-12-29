import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { scanRoots } from '../src/agent/projects/scanner.js';

test('repos and folders holding no repo are projects; folders of repos are groups', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-scan-'));
  for (const dir of ['app/.git', 'group/one/.git', 'group/notes/drafts', 'misc', 'notes/a/b']) fs.mkdirSync(path.join(root, dir), { recursive: true });
  const found = scanRoots([{ label: 'Personal', path: root }]).map((p) => p.relativePath).sort();
  assert.deepEqual(found, ['app', 'group/notes', 'group/one', 'misc', 'notes']);
});
