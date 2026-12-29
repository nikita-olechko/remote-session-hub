const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 8;

/** Counts failures per key in a sliding window; `max` failures within it block the key. */
export function createRateLimiter({ max = MAX_FAILURES, windowMs = WINDOW_MS } = {}) {
  const failures = new Map();

  const recent = (key) => (failures.get(key) || []).filter((t) => Date.now() - t < windowMs);

  return {
    isBlocked: (key) => recent(key).length >= max,
    recordFailure: (key) => failures.set(key, [...recent(key), Date.now()]),
    reset: (key) => failures.delete(key),
  };
}
