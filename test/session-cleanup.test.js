import assert from 'node:assert/strict';
import { test } from 'node:test';
import { holdForOpenTasks, nextDailyRun, staleSessions } from '../src/agent/sessions/cleanup/rules.js';

const DAY = 24 * 60 * 60 * 1000;
const now = Date.UTC(2026, 11, 3, 12);

test('idle sessions unused for a week, or whose folder is gone, are stale', () => {
  const sessions = [
    { pid: 1, name: 'old', cwd: 'D:\a', status: 'idle', statusUpdatedAt: now - 8 * DAY },
    { pid: 2, name: 'recent', cwd: 'D:\b', status: 'idle', statusUpdatedAt: now - 2 * DAY },
    { pid: 3, name: 'gone', cwd: 'D:\missing', status: 'idle', statusUpdatedAt: now - DAY },
    { pid: 4, name: 'busy', cwd: 'D:\c', status: 'busy', statusUpdatedAt: now - 9 * DAY },
    { pid: 5, name: 'asking', cwd: 'D:\d', status: 'idle', waitingFor: 'permission', statusUpdatedAt: now - 9 * DAY },
    { pid: 6, name: 'fitness-tracker-98', cwd: 'D:\e', status: 'idle', statusUpdatedAt: now - 9 * DAY },
  ];
  const stale = staleSessions(sessions, { now, idleDays: 7, keep: ['Fitness-Tracker'], folderExists: (p) => p !== 'D:\missing' });
  assert.deepEqual(stale.map((s) => [s.pid, s.reason]), [[1, 'unused for 8 days'], [3, 'its folder no longer exists']]);
});

test('the daily run is the next time the clock reads the set time', () => {
  const base = new Date(2026, 11, 3, 10, 0);
  assert.equal(nextDailyRun('04:00', base).getTime(), new Date(2026, 11, 4, 4, 0).getTime());
  assert.equal(nextDailyRun('23:30', base).getTime(), new Date(2026, 11, 3, 23, 30).getTime());
});

test('stale sessions with an open task are kept', () => {
  const stale = [{ pid: 1, sessionId: 'a', name: 'one' }, { pid: 2, sessionId: 'b', name: 'two' }, { pid: 3, sessionId: null, name: 'three' }];
  const tasks = [
    { sessionId: 'a', status: 'open', text: 'Add docs to Studio' },
    { sessionId: 'b', status: 'done', text: 'Finished' },
    { sessionId: null, status: 'open', text: 'Unattached' },
  ];
  const { stale: free, held } = holdForOpenTasks(stale, tasks);
  assert.deepEqual(free.map((s) => s.pid), [2, 3]);
  assert.deepEqual(held.map((s) => [s.pid, s.task]), [[1, 'Add docs to Studio']]);
});
