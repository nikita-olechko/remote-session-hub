import path from 'node:path';
import { isActive } from '../../../shared/task-status.js';

const DAY_MS = 24 * 60 * 60 * 1000;

const lastActive = (s) => s.statusUpdatedAt || s.updatedAt || s.startedAt || 0;
const label = (s) => s.name || (s.cwd ? path.basename(s.cwd) : String(s.pid));

/** True when `keep` names the session or its folder (case-insensitive substring). */
function isKept(s, keep) {
  const haystack = [s.name, s.cwd].filter(Boolean).join(' ').toLowerCase();
  return keep.some((k) => k && haystack.includes(k.toLowerCase()));
}

/**
 * Idle sessions to archive: unused for `idleDays`, or whose folder no longer exists. Busy
 * sessions, ones waiting on a prompt, and ones `keep` names are left alone.
 */
export function staleSessions(sessions, { now = Date.now(), idleDays = 7, keep = [], folderExists }) {
  const stale = [];
  for (const s of sessions) {
    if (s.status !== 'idle' || s.waitingFor || isKept(s, keep)) continue;
    const idleMs = now - lastActive(s);
    let reason = null;
    if (s.cwd && !folderExists(s.cwd)) reason = 'its folder no longer exists';
    else if (idleMs >= idleDays * DAY_MS) reason = `unused for ${Math.floor(idleMs / DAY_MS)} days`;
    if (reason) stale.push({ pid: s.pid, sessionId: s.sessionId || null, name: label(s), cwd: s.cwd || null, reason });
  }
  return stale;
}

/** The next time the local wall clock reads `at` ("HH:MM"), after `now`. */
export function nextDailyRun(at, now = new Date()) {
  const [h, m] = /^(\d{1,2}):(\d\d)$/.exec(at || '')?.slice(1).map(Number) ?? [4, 0];
  const next = new Date(now);
  next.setHours(h, m, 0, 0);
  if (next <= now) next.setDate(next.getDate() + 1);
  return next;
}

/** Splits stale sessions into those safe to archive and those `held` by an open task on the Tasks page. */
export function holdForOpenTasks(stale, tasks) {
  const open = tasks.filter(isActive);
  const held = [];
  const free = [];
  for (const s of stale) {
    const task = open.find((t) => t.sessionId && t.sessionId === s.sessionId);
    (task ? held : free).push(task ? { ...s, task: task.text } : s);
  }
  return { stale: free, held };
}
