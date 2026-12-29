/** What the usage window scheduler in this process last did, for the Scripts page. */
const status = { running: false, config: null, lastCheck: null, lastOutcome: null, lastOk: null, nextCheck: null };

export function recordStart(config) {
  Object.assign(status, { running: true, config });
}

export function recordCheck(outcome, ok, nextCheck) {
  Object.assign(status, { lastCheck: new Date().toISOString(), lastOutcome: outcome, lastOk: ok, nextCheck: nextCheck.toISOString() });
}

export const schedulerStatus = () => ({ ...status });
