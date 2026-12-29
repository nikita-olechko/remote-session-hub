import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sessionWindows } from '../web/js/sessions.js';

const now = Date.parse('2026-10-27T12:00:00Z');
const hours = (n) => n * 3_600_000;

test('windows follow the current reset, each starting two minutes after the last resets', () => {
  const usage = { known: true, fiveHour: { active: true, resetsAt: new Date(now + hours(1)).toISOString() } };
  const windows = sessionWindows(usage, now);
  assert.equal(windows[0].current, true);
  assert.equal(windows[0].end.getTime(), now + hours(1));
  const starts = windows.slice(1).map((w) => w.start.getTime() - now);
  assert.deepEqual(starts, [hours(1), hours(6), hours(11), hours(16), hours(21)].map((ms) => ms + 120_000));
});

test('without a running window the next one starts now', () => {
  const windows = sessionWindows({ known: true, fiveHour: { active: false, resetsAt: null } }, now);
  assert.equal(windows[0].current, false);
  assert.equal(windows[0].start.getTime(), now);
  assert.equal(windows.length, 5);
});
