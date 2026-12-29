import { createLogger } from '../../shared/log.js';
import { asapRunAt } from './usage-monitor.js';

const log = createLogger('schedules');
const TICK_MS = 15_000;
const OFFLINE_NOTE = 'Waiting for the machine to come online';
const USAGE_NOTE = 'Waiting for usage to free up';

/** The task's images, inlined so the machine running it can save its own copies. */
function inlineAttachments(task, attachments) {
  return (task.attachments || []).map((id) => attachments.read(id)).filter(Boolean)
    .map(({ id, type, data }) => ({ id, type, data: data.toString('base64') }));
}

/** The agent command that carries out a task. */
function commandFor(task, attachments) {
  const images = inlineAttachments(task, attachments);
  if (task.kind === 'message') return { type: 'send-message', sessionId: task.sessionId, message: task.prompt, attachments: images };
  return {
    attachments: images,
    type: 'run-prompt',
    projectId: task.projectId,
    prompt: task.prompt,
    effort: task.effort,
    closeExisting: Boolean(task.closeExisting),
    carryContext: Boolean(task.carryContext),
    label: task.label || null,
  };
}

/**
 * Sends due tasks to their machines. A task whose machine is offline waits until it is back, and
 * an ASAP task waits until usage is available, keeping its estimated time current.
 */
export function startScheduleRunner({ store, registry, usage, history, attachments }) {
  const inFlight = new Set();

  async function run(task) {
    const machine = registry.list().find((m) => m.id === task.machineId);
    if (!machine?.online) {
      if (task.note !== OFFLINE_NOTE) store.update(task.id, { note: OFFLINE_NOTE });
      return;
    }
    inFlight.add(task.id);
    store.update(task.id, { status: 'starting', note: null });
    const result = await registry.dispatch(task.machineId, commandFor(task, attachments)).catch((error) => ({ ok: false, message: error.message }));
    inFlight.delete(task.id);
    if (!store.get(task.id)) return;
    if (result.retry) {
      store.update(task.id, { status: 'scheduled', note: result.message });
      return;
    }
    const ok = result.ok;
    store.update(task.id, {
      status: ok ? 'sent' : 'failed',
      result: { message: result.message, sessionName: result.sessionName || null, at: new Date().toISOString() },
    });
    if ((!task.kind || task.kind === 'session') && history) {
      history.record({
        prompt: task.prompt, projectId: task.projectId, projectName: task.projectName,
        machineId: task.machineId, machineName: task.machineName,
        effort: task.effort, attachments: task.attachments, sessionName: result.sessionName, ok, message: result.message,
      });
    }
    log[ok ? 'info' : 'warn'](`task ${task.id} in ${task.projectName} on ${task.machineName}: ${result.message}`);
  }

  /** True when an ASAP task may run now; otherwise records when it is expected to. */
  async function usageAllows(task) {
    const current = await usage.get();
    if (current.available !== false) return true;
    const runAt = asapRunAt(current).toISOString();
    if (task.note !== USAGE_NOTE || task.runAt !== runAt) store.update(task.id, { note: USAGE_NOTE, runAt });
    return false;
  }

  async function tick() {
    for (const task of store.due().filter((t) => !inFlight.has(t.id))) {
      if (task.asap && !(await usageAllows(task))) continue;
      if (store.get(task.id)?.status === 'scheduled') run(task);
    }
  }
  setInterval(tick, TICK_MS).unref();
  return { tick };
}
