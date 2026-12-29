import { createRateLimiter } from './rate-limit.js';

const ALL = 'all';

/**
 * Limits wrong sign-ins per client and across all clients, so guessing from many addresses is
 * throttled too. A success clears only that client's count.
 */
export function createLoginGuard({ perClient = 8, overall = 40 } = {}) {
  const clients = createRateLimiter({ max: perClient });
  const everyone = createRateLimiter({ max: overall });
  return {
    isBlocked: (ip) => clients.isBlocked(ip) || everyone.isBlocked(ALL),
    recordFailure: (ip) => {
      clients.recordFailure(ip);
      everyone.recordFailure(ALL);
    },
    reset: (ip) => clients.reset(ip),
  };
}
