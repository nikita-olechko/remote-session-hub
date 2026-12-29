import path from 'node:path';
import { loadConfig, saveConfig } from '../../shared/config.js';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Wanted reset times from `HH:MM,HH:MM`, or none for `none`. */
function parseResetTimes(value) {
  if (value === 'none') return [];
  const times = value.split(',').map((t) => t.trim());
  if (!times.every((t) => TIME.test(t))) throw new Error('--resets takes 24-hour times like 09:00,14:00, or none');
  return times;
}

function parseTimeZone(zone) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    return zone;
  } catch {
    throw new Error(`Unknown time zone: ${zone}`);
  }
}

export const describeResets = (s) => (s.resetTimes?.length ? `, aligned to reset at ${s.resetTimes.join(' and ')} ${s.timeZone} when possible` : '');

export default function scheduler({ flags, positional }) {
  const [mode] = positional;
  if (mode !== 'on' && mode !== 'off') throw new Error('Usage: scheduler <on|off> [--retry <minutes>] [--model <model>] [--cwd <dir>] [--resets <HH:MM,...|none>] [--tz <IANA zone>]');
  const config = loadConfig();
  const next = { ...config.scheduler, enabled: mode === 'on' };
  if (flags.retry) {
    const minutes = Number(flags.retry);
    if (!(minutes >= 1)) throw new Error('--retry must be a number of minutes');
    next.retryMinutes = minutes;
  }
  delete next.intervalMinutes;
  if (typeof flags.model === 'string') next.model = flags.model;
  if (typeof flags.cwd === 'string') next.cwd = path.resolve(flags.cwd);
  if (typeof flags.resets === 'string') next.resetTimes = parseResetTimes(flags.resets);
  if (typeof flags.tz === 'string') next.timeZone = parseTimeZone(flags.tz);
  config.scheduler = next;
  saveConfig(config);
  console.log(next.enabled
    ? `Scheduler on: starts a window with ${next.model || 'the default model'} two minutes after each one resets${describeResets(next)} (retrying every ${next.retryMinutes} min when usage can't be read). Restart the connector to apply.`
    : 'Scheduler off. Restart the connector to apply.');
}
