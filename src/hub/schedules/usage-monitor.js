import { fetchUsage } from '../../shared/claude-usage.js';

const MAX_AGE_MS = 60_000;

/** Account usage, fetched at most once a minute. A failed fetch is reported as `{ error }`. */
export function createUsageMonitor({ fetch = fetchUsage, maxAgeMs = MAX_AGE_MS } = {}) {
  let cached = null;
  let fetchedAt = 0;
  let pending = null;

  return {
    get() {
      if (cached && Date.now() - fetchedAt < maxAgeMs) return Promise.resolve(cached);
      pending ??= fetch()
        .catch((error) => ({ error: error.message }))
        .then((usage) => {
          cached = usage;
          fetchedAt = Date.now();
          pending = null;
          return usage;
        });
      return pending;
    },
  };
}

/** When an ASAP task can run: now while usage is available or unknown, else when it frees up. */
export const asapRunAt = (usage) => (usage?.available === false && usage.availableAt ? usage.availableAt : new Date());
