import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CREDENTIALS = path.join(os.homedir(), '.claude', '.credentials.json');
const USAGE_URL = 'https://api.anthropic.com/api/oauth/usage';
const FULL = 100;

/** Claude Code's OAuth access token, or null when missing or expired. */
function accessToken() {
  try {
    const { claudeAiOauth: oauth } = JSON.parse(fs.readFileSync(CREDENTIALS, 'utf8'));
    if (!oauth?.accessToken || (oauth.expiresAt && oauth.expiresAt <= Date.now())) return null;
    return oauth.accessToken;
  } catch {
    return null;
  }
}

/** A usage window, active while its reset time is in the future. */
function parseWindow(window, now) {
  const resetsAt = window?.resets_at ? new Date(window.resets_at) : null;
  const active = Boolean(resetsAt && resetsAt.getTime() > now);
  return { active, resetsAt: active ? resetsAt : null, utilization: active ? window.utilization ?? 0 : 0 };
}

/**
 * The five-hour and weekly windows from a usage response. Usage is available while neither is
 * full; otherwise `availableAt` is when the last full window resets.
 */
export function parseUsage(usage, now = Date.now()) {
  const fiveHour = parseWindow(usage?.five_hour, now);
  const sevenDay = parseWindow(usage?.seven_day, now);
  const full = [fiveHour, sevenDay].filter((w) => w.active && w.utilization >= FULL);
  return {
    ...fiveHour,
    fiveHour,
    sevenDay,
    available: !full.length,
    availableAt: full.length ? new Date(Math.max(...full.map((w) => w.resetsAt.getTime()))) : null,
  };
}

/** Current usage for the signed-in account; throws when it cannot be determined. */
export async function fetchUsage() {
  const token = accessToken();
  if (!token) throw new Error('no valid Claude Code OAuth token');
  const res = await fetch(USAGE_URL, {
    headers: { Authorization: `Bearer ${token}`, 'anthropic-beta': 'oauth-2025-04-20' },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`usage endpoint responded ${res.status}`);
  return parseUsage(await res.json());
}
