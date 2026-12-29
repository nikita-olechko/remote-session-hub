import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { createAttachmentStore } from '../src/shared/attachments.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-attachments-'));

test('saves, reads and locates images by id', () => {
  const store = createAttachmentStore(dir);
  const { id, type, size } = store.save('image/png', Buffer.from('png-bytes'));
  assert.equal(type, 'image/png');
  assert.equal(size, 9);
  assert.equal(store.path(id), path.join(dir, `${id}.png`));
  assert.deepEqual(store.read(id).data, Buffer.from('png-bytes'));
  assert.equal(store.read(id).type, 'image/png');
});

test('rejects unknown types and unsafe ids', () => {
  const store = createAttachmentStore(dir);
  assert.throws(() => store.save('text/html', Buffer.from('x')));
  assert.throws(() => store.write('../../evil', 'image/png', Buffer.from('x')));
  assert.equal(store.read('../config'), null);
  assert.equal(store.has('f'.repeat(32)), false);
});
