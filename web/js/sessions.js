const HOUR_MS = 60 * 60 * 1000;
export const WINDOW_MS = 5 * HOUR_MS;
const AFTER_RESET_MS = 2 * 60 * 1000;
const HORIZON_MS = 24 * HOUR_MS;

/**
 * Predicted session windows over the next 24 hours, as the hub's usage scheduler will start them
 * (aligned to its reset times), or each two minutes after the previous one resets when the hub
 * sends none. The first entry is the current window (`current: true`) when one is running.
 */
export function sessionWindows(usage, now = Date.now()) {
  if (Array.isArray(usage?.windows)) {
    return usage.windows.map((w) => ({ start: new Date(w.start), end: new Date(w.end), current: w.current }));
  }
  const resetsAt = usage?.known && usage.fiveHour?.active ? new Date(usage.fiveHour.resetsAt).getTime() : null;
  const windows = resetsAt ? [{ start: new Date(resetsAt - WINDOW_MS), end: new Date(resetsAt), current: true }] : [];
  const first = resetsAt ? resetsAt + AFTER_RESET_MS : now;
  for (let start = first; start - now < HORIZON_MS; start += WINDOW_MS) {
    windows.push({ start: new Date(start), end: new Date(start + WINDOW_MS), current: false });
  }
  return windows;
}
