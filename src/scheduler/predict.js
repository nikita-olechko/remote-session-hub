import { mayStartWindow, nextAnchorStart, resetFor, WINDOW_MS } from './anchors.js';

const AFTER_RESET_MS = 2 * 60_000;
const ANCHOR_DELAY_MS = 60_000;
const HORIZON_MS = 24 * 3_600_000;

/**
 * Session windows the scheduler will start over the next 24 hours: each two minutes after the
 * previous one resets, holding off until the next anchor when one would overrun it. The current
 * window comes first (`current: true`) when one is running.
 */
export function predictWindows(fiveHour, { resetTimes, timeZone } = {}, now = Date.now()) {
  const resetsAt = fiveHour?.active ? new Date(fiveHour.resetsAt).getTime() : null;
  const windows = resetsAt ? [{ start: resetsAt - WINDOW_MS, end: resetsAt, current: true }] : [];
  let at = resetsAt ? resetsAt + AFTER_RESET_MS : now;
  while (at - now < HORIZON_MS) {
    if (mayStartWindow(resetTimes, timeZone, at)) {
      const end = resetFor(at);
      windows.push({ start: at, end, current: false });
      at = end + AFTER_RESET_MS;
    } else {
      at = nextAnchorStart(resetTimes, timeZone, at) + ANCHOR_DELAY_MS;
    }
  }
  return windows.map((w) => ({ ...w, start: new Date(w.start).toISOString(), end: new Date(w.end).toISOString() }));
}
