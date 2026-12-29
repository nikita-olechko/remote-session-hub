const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "PT10M" → "10 min", "P1D" → "1 day". */
export function isoDuration(value) {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(value || '');
  if (!m) return null;
  const parts = [[m[1], 'day'], [m[2], 'h'], [m[3], 'min'], [m[4], 's']].filter(([n]) => n && Number(n));
  return parts.map(([n, unit]) => (unit === 'day' ? `${n} day${n === '1' ? '' : 's'}` : `${n} ${unit}`)).join(' ') || null;
}

/** Wall-clock time from a task's local start boundary, e.g. "2026-10-27T09:00:00-08:00" → "09:00". */
const clock = (start) => (start && /T(\d\d:\d\d)/.exec(start)?.[1]) || null;

const weekdays = (mask) => DAYS.filter((_, i) => mask & (1 << i)).join(', ');

function describeTrigger(t) {
  const at = clock(t.start) ? ` at ${clock(t.start)}` : '';
  let text;
  switch (t.kind) {
    case 'Logon': text = 'At logon'; break;
    case 'Boot': text = 'At startup'; break;
    case 'Idle': text = 'When idle'; break;
    case 'Event': text = 'On a system event'; break;
    case 'SessionStateChange': text = 'On session lock/unlock'; break;
    case 'Daily': text = t.daysInterval > 1 ? `Every ${t.daysInterval} days${at}` : `Daily${at}`; break;
    case 'Weekly': text = `${t.weeksInterval > 1 ? `Every ${t.weeksInterval} weeks` : 'Weekly'}${t.daysOfWeek ? ` on ${weekdays(t.daysOfWeek)}` : ''}${at}`; break;
    case 'Time': text = t.repeat ? '' : `Once on ${t.start?.slice(0, 10)}${at}`; break;
    default: text = t.kind || 'Custom trigger';
  }
  const every = isoDuration(t.repeat);
  if (every) text = `${text ? `${text}, then every` : 'Every'} ${every}${isoDuration(t.repeatFor) ? ` for ${isoDuration(t.repeatFor)}` : ''}`;
  if (isoDuration(t.delay)) text += ` (after ${isoDuration(t.delay)})`;
  return t.enabled === false ? `${text} (trigger off)` : text;
}

/** A task's triggers as one line. */
export const describeTriggers = (triggers = []) => triggers.map(describeTrigger).join('; ') || 'No trigger (run by hand)';

const RESULTS = {
  0: [true, 'Succeeded'],
  0x41300: [true, 'Ready'],
  0x41301: [true, 'Running'],
  0x41303: [null, 'Has not run yet'],
  0x41306: [false, 'Terminated'],
  0x8004131f: [null, 'Skipped: an instance was already running'],
  0x800710e0: [null, 'Skipped: an instance was already running'],
  0x80070002: [false, 'Failed: file not found'],
  0x80070005: [false, 'Failed: access denied'],
  0xc000013a: [false, 'Stopped (Ctrl+C or closed)'],
};

/** A task's last result code in words, with whether it means success (null = neither). */
export function describeResult(code) {
  if (code === null || code === undefined) return null;
  const known = RESULTS[code >>> 0];
  if (known) return { ok: known[0], text: known[1], code };
  if (code > 0 && code < 0x10000) return { ok: false, text: `Exited with code ${code}`, code };
  return { ok: false, text: `Failed: 0x${(code >>> 0).toString(16).toUpperCase()}`, code };
}
