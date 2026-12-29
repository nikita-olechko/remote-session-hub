import { fetchUsage } from '../shared/claude-usage.js';
import { createLogger } from '../shared/log.js';
import { repoRoot } from '../shared/paths.js';
import { mayStartWindow, nextAnchorStart } from './anchors.js';
import { startUsageWindow } from './kick.js';
import { recordCheck, recordStart } from './status.js';

const log = createLogger('scheduler');
const FIRST_CHECK_MS = 10_000;
export const AFTER_RESET_MS = 2 * 60_000;
const UNSETTLED_MS = 5 * 60_000;
const ANCHOR_DELAY_MS = 60_000;

/**
 * Next check: two minutes after the active window resets, so the next window starts right away.
 * A window that is not showing yet is checked again shortly; unknown usage waits `retryMs`.
 */
export function nextCheckDelay(window, retryMs, now = Date.now()) {
  if (!window) return retryMs;
  if (!window.resetsAt) return UNSETTLED_MS;
  return Math.max(AFTER_RESET_MS, window.resetsAt.getTime() - now + AFTER_RESET_MS);
}

/** When to check again after holding off: a minute into the next anchor start. */
export function heldDelay(config, now = Date.now()) {
  return nextAnchorStart(config.resetTimes, config.timeZone, now) - now + ANCHOR_DELAY_MS;
}

/**
 * Checks the usage window and starts a new one with a short prompt when none is active, unless
 * that window would still be running when one of the wanted resets' windows should begin.
 */
async function check(config) {
  let window = null;
  try {
    window = await fetchUsage();
  } catch (error) {
    log.warn(`usage window unknown (${error.message}); starting one anyway`);
  }
  if (window?.active) {
    log.info(`window active (${window.utilization}% used), resets ${window.resetsAt.toISOString()}`);
    return { window, outcome: `Window active (${window.utilization}% used)`, ok: true };
  }
  if (window && !mayStartWindow(config.resetTimes, config.timeZone, Date.now())) {
    log.info(`no active window; holding off so windows reset at ${config.resetTimes.join(' and ')} (${config.timeZone})`);
    return { held: true, outcome: 'Held off to keep the reset times', ok: true };
  }
  try {
    const reply = await startUsageWindow({ cwd: config.cwd || repoRoot, prompt: config.prompt, model: config.model });
    log.info(`no active window; started one: "${reply.slice(0, 80)}"`);
    return { window: await fetchUsage().catch(() => null), outcome: 'Started a window', ok: true };
  } catch (error) {
    log.error(`starting a window failed: ${error.message}`);
    return { window: null, outcome: `Starting a window failed: ${error.message}`, ok: false };
  }
}

/** Starts the next usage window as each one resets, beginning with a check at launch. */
export function startScheduler(config) {
  const retryMs = config.retryMinutes * 60 * 1000;
  const loop = async () => {
    const { window, held, outcome, ok } = await check(config);
    const delay = held ? heldDelay(config) : nextCheckDelay(window, retryMs);
    recordCheck(outcome, ok, new Date(Date.now() + delay));
    log.info(`next check ${new Date(Date.now() + delay).toISOString()}`);
    setTimeout(loop, delay);
  };
  setTimeout(loop, FIRST_CHECK_MS);
  recordStart(config);
  const anchored = config.resetTimes?.length ? `, aligned to reset at ${config.resetTimes.join(' and ')} (${config.timeZone})` : '';
  log.info(`starting a new usage window two minutes after each one resets${anchored}`);
}
