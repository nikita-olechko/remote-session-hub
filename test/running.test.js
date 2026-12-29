import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

process.env.SESSION_HUB_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-running-'));
const { clearRunning, disconnectedRecords, recordRunning } = await import('../src/agent/launch/running.js');
const { paths } = await import('../src/shared/paths.js');

const DEAD_PID = 999_999;

test('a record whose terminal is gone counts as disconnected', () => {
  recordRunning('aaaaaaaaaaaa', DEAD_PID, 'spec.json');
  fs.writeFileSync(path.join(paths.running, 'bbbbbbbbbbbb.pid'), String(DEAD_PID));
  const records = disconnectedRecords().sort((a, b) => a.projectId.localeCompare(b.projectId));
  assert.deepEqual(records, [
    { projectId: 'aaaaaaaaaaaa', pid: DEAD_PID, specFile: 'spec.json' },
    { projectId: 'bbbbbbbbbbbb', pid: DEAD_PID, specFile: null },
  ]);
});

test('a clean exit clears the record', () => {
  recordRunning('cccccccccccc', DEAD_PID, null);
  clearRunning('cccccccccccc', DEAD_PID);
  assert.ok(!disconnectedRecords().some((r) => r.projectId === 'cccccccccccc'));
});
