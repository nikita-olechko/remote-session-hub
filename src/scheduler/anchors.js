const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
export const WINDOW_MS = 5 * HOUR_MS;

/** Milliseconds that `timeZone`'s wall clock is ahead of UTC at `at`. */
function zoneOffset(at, timeZone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
  }).formatToParts(at).map((p) => [p.type, Number(p.value)]));
  const wall = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  return wall - Math.floor(at / 1000) * 1000;
}

/** The instant at which `timeZone`'s clock shows `hh:mm` on the local day containing `at`. */
function localTimeOn(at, hhmm, timeZone) {
  const [h, m] = hhmm.split(':').map(Number);
  const local = new Date(at + zoneOffset(at, timeZone));
  const naive = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), h, m);
  return naive - zoneOffset(naive - zoneOffset(naive, timeZone), timeZone);
}

/**
 * Start times (each five hours before a wanted reset) from a day before `now` to two days after,
 * sorted; a window started at one resets at the wanted time.
 */
export function anchorStarts(resetTimes, timeZone, now) {
  const starts = [];
  for (let day = -1; day <= 2; day += 1) {
    for (const time of resetTimes) starts.push(localTimeOn(now + day * DAY_MS, time, timeZone) - WINDOW_MS);
  }
  return [...new Set(starts)].sort((a, b) => a - b);
}

/** A window's reset: five hours after the start of the hour it began in. */
export const resetFor = (start) => Math.floor(start / HOUR_MS) * HOUR_MS + WINDOW_MS;

/**
 * Whether a window started at `now` keeps the wanted resets: it must not still be running at an
 * anchor start, or that anchor's window could not begin on time.
 */
export function mayStartWindow(resetTimes, timeZone, now) {
  if (!resetTimes?.length) return true;
  const begin = Math.floor(now / HOUR_MS) * HOUR_MS;
  const end = resetFor(now);
  return !anchorStarts(resetTimes, timeZone, now).some((a) => a > begin && a < end);
}

/** The next anchor start after `now`. */
export function nextAnchorStart(resetTimes, timeZone, now) {
  return anchorStarts(resetTimes, timeZone, now).find((a) => a > now);
}
