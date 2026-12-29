import { createLogger } from '../../shared/log.js';

const log = createLogger('inbox');
const TICK_MS = 15_000;
const MAX_ATTEMPTS = 20;
const ENDED_GRACE_MS = 60_000;

/** Where a pending message's session is now: its machine and live session entry, if any. */
function locate(message, machines) {
  for (const machine of machines) {
    const session = (machine.sessions || []).find((s) => message.sessionId && s.id === message.sessionId);
    if (session) return { machine, session };
  }
  return { machine: machines.find((m) => m.id === message.machineId) || null, session: null };
}

/**
 * Delivers held messages: typed into a running terminal session, left for the session's hook when
 * it has no terminal, and, when the session has ended, by reopening its task or starting a session
 * in its project. Pauses with the kill switch.
 */
export function startInboxDeliverer({ inbox, registry, todos, autonomy, audit }) {
  const inFlight = new Set();

  async function attempt(message, command, via) {
    inFlight.add(message.id);
    try {
      const result = await registry.dispatch(command.machineId, command.body).catch((error) => ({ ok: false, message: error.message }));
      if (result.ok) {
        inbox.delivered(message.id, via);
        audit?.record('inbox-delivered', { id: message.id, via, sessionName: result.sessionName || message.sessionName, task: message.resumeTask, ref: message.ref });
      } else if (!result.retry) {
        const failed = inbox.attempt(message.id, result.message, MAX_ATTEMPTS);
        if (failed?.status === 'failed') audit?.record('inbox-failed', { id: message.id, error: result.message, task: message.resumeTask });
      }
    } finally {
      inFlight.delete(message.id);
    }
  }

  function plan(message, machines, now) {
    const { machine, session } = locate(message, machines);
    if (!machine?.online) return null;
    if (session) {
      if (!session.canMessage) return null;
      return { via: 'typed', machineId: machine.id, body: { type: 'send-message', sessionId: session.id, message: message.message } };
    }
    if (message.sessionId && now - Date.parse(message.createdAt) < ENDED_GRACE_MS) return null;
    const task = message.resumeTask && todos?.get(message.resumeTask);
    if (task && task.machineId === machine.id) {
      const { id, text, notes, sessionId, sessionName, projectId, cwd } = task;
      return {
        via: 'resumed',
        machineId: machine.id,
        body: { type: 'resume-task', mode: 'resume', task: { id, text, notes: notes || [], sessionId, sessionName, projectId, cwd }, message: message.message },
      };
    }
    if (!message.projectId) return null;
    return {
      via: 'started',
      machineId: machine.id,
      body: { type: 'relay-message', projectId: message.projectId, message: message.message, from: message.from, fallback: true, label: '' },
    };
  }

  async function tick(now = Date.now()) {
    if (autonomy?.state().paused) return;
    const machines = registry.list();
    const sends = [];
    for (const message of inbox.pending()) {
      if (inFlight.has(message.id)) continue;
      const command = plan(message, machines, now);
      if (command) sends.push(attempt(message, command, command.via).catch((error) => log.warn(`delivering ${message.id}: ${error.message}`)));
    }
    await Promise.all(sends);
  }

  const timer = setInterval(() => tick().catch((error) => log.warn(error.message)), TICK_MS);
  timer.unref();
  return { tick };
}
