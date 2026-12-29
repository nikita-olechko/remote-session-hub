import fs from 'node:fs';
import path from 'node:path';

export const LIMITS = { maxHops: 3, maxPerRoot: 5, maxPerHour: 20 };
const HOUR_MS = 60 * 60 * 1000;

/**
 * The kill switch and the caps on hand-offs: how deep a chain may go, how many tasks one root task
 * may hand off, and how many hand-offs the hub carries an hour.
 */
export function createAutonomy(file, limits = LIMITS) {
  let state = { paused: false, pausedAt: null, lastRefusal: null };
  try {
    state = { ...state, ...JSON.parse(fs.readFileSync(file, 'utf8')) };
  } catch {
    // Defaults: running
  }
  const sent = [];

  function save() {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(state, null, 2));
  }

  function refuse(reason) {
    state.lastRefusal = { at: new Date().toISOString(), reason };
    save();
    return reason;
  }

  return {
    limits,
    state: () => ({ ...state }),

    setPaused(paused) {
      state.paused = paused === true;
      state.pausedAt = state.paused ? new Date().toISOString() : null;
      save();
      return { ...state };
    },

    /** Why a hand-off may not go out now, or null; counts it when allowed. */
    checkHandoff({ hops = 0, perRoot = 0 } = {}, now = Date.now()) {
      if (state.paused) return 'Hand-offs and automatic wake-ups are paused on the Tasks page';
      while (sent.length && now - sent[0] > HOUR_MS) sent.shift();
      if (hops > limits.maxHops) return refuse(`This chain is ${hops} hand-offs deep; the limit is ${limits.maxHops}. Ask the main session or the user instead.`);
      if (perRoot >= limits.maxPerRoot) return refuse(`This root task already handed off ${perRoot} tasks; the limit is ${limits.maxPerRoot}.`);
      if (sent.length >= limits.maxPerHour) return refuse(`The hub has carried ${sent.length} hand-offs in the last hour; the limit is ${limits.maxPerHour}.`);
      sent.push(now);
      return null;
    },
  };
}
