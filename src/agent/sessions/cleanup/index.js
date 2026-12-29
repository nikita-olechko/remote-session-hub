import fs from 'node:fs';
import { createLogger } from '../../../shared/log.js';
import { agentRequest } from '../../hub/request.js';
import { typeIntoConsole } from '../../launch/console-input.js';
import { liveSessions } from '../active.js';
import { holdForOpenTasks, nextDailyRun, staleSessions } from './rules.js';

const log = createLogger('cleanup');
const EXIT_WAIT_MS = 15_000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const isAlive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
};

async function waitForExit(pid) {
  for (const end = Date.now() + EXIT_WAIT_MS; Date.now() < end; await sleep(500)) {
    if (!isAlive(pid)) return true;
  }
  return false;
}

/** `/exit` ends the session cleanly, which also archives its claude.ai session. Retries once. */
async function archive(session) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    await typeIntoConsole(session.pid, '/exit');
    if (await waitForExit(session.pid)) return true;
  }
  return false;
}

/**
 * Live terminal sessions the cleanup rules mark as stale, minus those `held` by an open task.
 * Throws when the hub's task list can't be read, so nothing is archived blind.
 */
export async function findStale(config) {
  const stale = staleSessions(liveSessions().filter((s) => s.entrypoint === 'cli'), { ...config, folderExists: fs.existsSync });
  if (!stale.length) return { stale, held: [] };
  const { items } = await agentRequest('/api/agent/todos/list', { all: true }).catch((error) => {
    throw new Error(`Could not read open tasks, so nothing was archived: ${error.message}`);
  });
  return holdForOpenTasks(stale, items);
}

/** Archives every stale session without open tasks, returning what was archived, held and would not close. */
export async function archiveStale(config) {
  const { stale, held } = await findStale(config);
  for (const s of held) log.info(`kept "${s.name}" (${s.reason}) for its open task "${s.task}"`);
  const archived = [];
  const failed = [];
  for (const s of stale) {
    const ok = await archive(s).catch(() => false);
    (ok ? archived : failed).push(s);
    log.info(`${ok ? 'archived' : 'could not close'} "${s.name}" (${s.reason})`);
  }
  return { stale, held, archived, failed };
}

/** What the daily session cleanup last did, for the Scripts page. */
const status = { config: null, lastRun: null, nextRun: null, outcome: null, ok: null };
export const cleanupStatus = () => ({ ...status });

/** Runs `archiveStale` once a day at `config.at` local time. */
export function startSessionCleanup(config) {
  status.config = config;

  async function run() {
    let outcome;
    let ok;
    try {
      const { stale, held, archived, failed } = await archiveStale(config);
      outcome = [
        stale.length ? `Archived ${archived.length} of ${stale.length}: ${stale.map((s) => `${s.name} (${s.reason})`).join(', ')}` : 'Nothing to archive',
        held.length && `kept for open tasks: ${held.map((s) => s.name).join(', ')}`,
      ].filter(Boolean).join('; ');
      ok = failed.length === 0;
    } catch (error) {
      outcome = error.message;
      ok = false;
    }
    Object.assign(status, { lastRun: new Date().toISOString(), outcome, ok });
    log[ok ? 'info' : 'warn'](`daily run: ${outcome}`);
  }

  function schedule() {
    const next = nextDailyRun(config.at);
    status.nextRun = next.toISOString();
    setTimeout(() => run().catch((error) => log.warn(error.message)).finally(schedule), next - Date.now()).unref();
  }

  schedule();
}
