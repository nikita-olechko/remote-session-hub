import assert from 'node:assert/strict';
import { test } from 'node:test';
import { paneFor } from '../src/agent/launch/tmux/panes.js';

test('a session is matched to the tmux pane of its nearest ancestor', () => {
  const panes = new Map([[100, '%1'], [200, '%2']]);
  const parents = { 103: 102, 102: 101, 101: 100, 100: 1, 300: 1 };
  const parent = (pid) => parents[pid] ?? null;
  assert.equal(paneFor(103, panes, parent), '%1');
  assert.equal(paneFor(200, panes, parent), '%2');
  assert.equal(paneFor(300, panes, parent), null);
});
