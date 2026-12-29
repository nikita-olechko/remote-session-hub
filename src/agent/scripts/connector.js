import { schedulerStatus } from '../../scheduler/status.js';
import { cleanupStatus } from '../sessions/cleanup/index.js';
import { repoRoot } from '../../shared/paths.js';

/** The connector's own usage window scheduler, as a Scripts page entry. */
export function schedulerEntry(owner) {
  const s = schedulerStatus();
  if (!s.running) return null;
  const { config } = s;
  const aligned = config.resetTimes?.length ? `, aligned to reset at ${config.resetTimes.join(' and ')} ${config.timeZone} when possible` : '';
  return {
    id: 'connector-usage-scheduler',
    kind: 'connector',
    source: 'Connector',
    name: 'Usage window scheduler',
    state: 'running',
    trigger: `Two minutes after each five-hour usage window resets${aligned}`,
    nextRun: s.nextCheck,
    lastRun: s.lastCheck,
    lastResult: s.lastOutcome ? { ok: s.lastOk, text: s.lastOutcome } : null,
    command: `claude -p "${config.prompt}"${config.model ? ` --model ${config.model}` : ''}`,
    workingDir: config.cwd || repoRoot,
    owner,
    mine: true,
    curated: true,
    summary: 'Starts a new Claude usage window with a one-line prompt whenever none is running, so the five-hour reset clock is always ticking.',
    touches: ['Anthropic usage API (api.anthropic.com/api/oauth/usage)', 'reads ~/.claude/.credentials.json', 'runs a hidden claude -p in its working folder', `logs to ~/.remote-session-hub/logs/connector.log [scheduler]`],
    processes: [],
  };
}

/** The daily cleanup that archives stale Claude Code sessions, as a Scripts page entry. */
export function cleanupEntry(owner) {
  const s = cleanupStatus();
  if (!s.config) return null;
  const { config } = s;
  return {
    id: 'connector-session-cleanup',
    kind: 'connector',
    source: 'Connector',
    name: 'Stale session cleanup',
    state: 'ready',
    trigger: `Daily at ${config.at}`,
    nextRun: s.nextRun,
    lastRun: s.lastRun,
    lastResult: s.outcome ? { ok: s.ok, text: s.outcome } : null,
    command: 'npm run cli -- clean-sessions',
    workingDir: repoRoot,
    owner,
    mine: true,
    curated: true,
    summary: `Closes idle Claude Code sessions unused for ${config.idleDays} days, or whose folder is gone, with /exit so their claude.ai session is archived; sessions with an open task on the Tasks page are kept${config.keep.length ? `; never touches ${config.keep.join(', ')}` : ''}.`,
    touches: ['reads ~/.claude/sessions', 'types /exit into session terminals', 'claude.ai/code session list', 'logs to ~/.remote-session-hub/logs/connector.log [cleanup]'],
    processes: [],
  };
}
