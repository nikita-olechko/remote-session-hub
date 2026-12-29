import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nextCheckDelay } from '../src/scheduler/index.js';
import { parseUsage } from '../src/shared/claude-usage.js';

const now = Date.parse('2026-10-27T12:00:00Z');
const minutes = (n) => n * 60 * 1000;

test('a window is active only while its reset time is in the future', () => {
  assert.equal(parseUsage({ five_hour: { utilization: 60, resets_at: '2026-10-27T14:00:00Z' } }, now).active, true);
  assert.equal(parseUsage({ five_hour: { utilization: 0, resets_at: '2026-10-27T11:00:00Z' } }, now).active, false);
  assert.equal(parseUsage({ five_hour: { utilization: 0, resets_at: null } }, now).active, false);
  assert.equal(parseUsage({}, now).active, false);
});

test('checks run two minutes after the window resets', () => {
  const resetsIn = (n) => ({ active: true, resetsAt: new Date(now + minutes(n)) });
  assert.equal(nextCheckDelay(resetsIn(120), minutes(15), now), minutes(122));
  assert.equal(nextCheckDelay(resetsIn(-5), minutes(15), now), minutes(2));
  assert.equal(nextCheckDelay({ active: false, resetsAt: null }, minutes(15), now), minutes(5));
  assert.equal(nextCheckDelay(null, minutes(15), now), minutes(15));
});

test('usage is unavailable while a window is full, until the last full one resets', () => {
  const at = (h) => new Date(now + h * 3_600_000).toISOString();
  assert.equal(parseUsage({ five_hour: { utilization: 99, resets_at: at(1) } }, now).available, true);
  const full = parseUsage({ five_hour: { utilization: 100, resets_at: at(1) }, seven_day: { utilization: 40, resets_at: at(30) } }, now);
  assert.equal(full.available, false);
  assert.equal(full.availableAt.toISOString(), at(1));
  const both = parseUsage({ five_hour: { utilization: 100, resets_at: at(1) }, seven_day: { utilization: 100, resets_at: at(30) } }, now);
  assert.equal(both.availableAt.toISOString(), at(30));
});
