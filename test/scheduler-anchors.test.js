import assert from 'node:assert/strict';
import { test } from 'node:test';
import { anchorStarts, mayStartWindow, nextAnchorStart, resetFor } from '../src/scheduler/anchors.js';
import { predictWindows } from '../src/scheduler/predict.js';

const RESETS = ['09:00', '14:00'];
const TZ = 'America/Toronto';
const at = (iso) => Date.parse(iso);
const hours = (windows) => windows.map((w) => `${w.start.slice(11, 16)}-${w.end.slice(11, 16)}`);

test('anchor starts sit five hours before each wanted reset, in local time', () => {
  const winter = anchorStarts(RESETS, TZ, at('2026-11-28T12:00:00Z')).map((a) => new Date(a).toISOString());
  assert.ok(winter.includes('2026-11-28T09:00:00.000Z'));
  assert.ok(winter.includes('2026-11-28T14:00:00.000Z'));
  const summer = anchorStarts(RESETS, TZ, at('2026-07-01T12:00:00Z')).map((a) => new Date(a).toISOString());
  assert.ok(summer.includes('2026-07-01T08:00:00.000Z'));
  assert.ok(summer.includes('2026-07-01T13:00:00.000Z'));
});

test('a window resets five hours after the hour it started in', () => {
  assert.equal(new Date(resetFor(at('2026-11-28T09:02:00Z'))).toISOString(), '2026-11-28T14:00:00.000Z');
});

test('windows that would overrun an anchor start are held back', () => {
  // 04:00 and 09:00 EST (09:00 and 14:00 UTC) are anchor starts.
  assert.equal(mayStartWindow(RESETS, TZ, at('2026-11-28T09:02:00Z')), true);
  assert.equal(mayStartWindow(RESETS, TZ, at('2026-11-28T14:02:00Z')), true);
  assert.equal(mayStartWindow(RESETS, TZ, at('2026-11-29T04:02:00Z')), true);
  assert.equal(mayStartWindow(RESETS, TZ, at('2026-11-29T05:30:00Z')), false);
  assert.equal(mayStartWindow(RESETS, TZ, at('2026-11-28T11:00:00Z')), false);
  assert.equal(mayStartWindow([], TZ, at('2026-11-28T11:00:00Z')), true);
  assert.equal(new Date(nextAnchorStart(RESETS, TZ, at('2026-11-28T11:00:00Z'))).toISOString(), '2026-11-28T14:00:00.000Z');
});

test('predicted windows keep the wanted resets and wait out the gap before them', () => {
  const fiveHour = { active: true, resetsAt: '2026-11-29T06:00:00Z' };
  const windows = predictWindows(fiveHour, { resetTimes: RESETS, timeZone: TZ }, at('2026-11-29T03:00:00Z'));
  assert.deepEqual(hours(windows), ['01:00-06:00', '09:01-14:00', '14:02-19:00', '19:02-00:00', '00:02-05:00']);
  const free = predictWindows(fiveHour, {}, at('2026-11-29T03:00:00Z'));
  assert.equal(hours(free)[1], '06:02-11:00');
});
