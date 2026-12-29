import { createLogger } from '../../shared/log.js';
import { findSession } from '../inbox/notify.js';

const log = createLogger('sweep');
const TICK_MS = 10 * 60 * 1000;
export const STALE_MS = 30 * 60 * 1000;
export const MAX_AUTO_RESUMES = 1;

/**
 * Finds handed-off tasks nobody is working on: never picked up, or whose session ended without
 * closing them. Each is resumed once automatically; after that it fails and its waiters are woken.
 */
export function startTaskSweep({ todos, registry, inbox, links, autonomy, audit }) {
  const pendingFor = (task) => inbox.pending().some((m) => m.resumeTask === task.id || (task.ref && m.ref === task.ref));

  function orphanReason(task, machine, now) {
    if (task.status !== 'open' || !task.parentId) return null;
    if (now - Date.parse(task.updatedAt || task.createdAt) < STALE_MS) return null;
    if (!machine?.online || pendingFor(task)) return null;
    if (!task.sessionId) return 'nobody picked it up';
    if (!findSession(registry, { sessionId: task.sessionId })) return 'its session ended without closing it';
    return null;
  }

  async function tick(now = Date.now()) {
    if (autonomy?.state().paused) return [];
    const machines = registry.list();
    const handled = [];
    for (const task of todos.list()) {
      const machine = machines.find((m) => m.id === task.machineId);
      const reason = orphanReason(task, machine, now);
      if (!reason) continue;
      if ((task.autoResumes || 0) >= MAX_AUTO_RESUMES) {
        const failed = todos.setStatus(task.id, 'failed', `Gave up: ${reason} again after an automatic resume`);
        audit?.record('task-orphan-failed', { task: task.id, reason });
        links.closed(failed, `${reason}, even after an automatic resume`);
        handled.push({ id: task.id, action: 'failed' });
        continue;
      }
      todos.update(task.id, { autoResumes: (task.autoResumes || 0) + 1 });
      const { id, text, notes, sessionId, sessionName, projectId, cwd } = task;
      const mode = sessionId ? 'resume' : 'new';
      const result = await registry.dispatch(machine.id, { type: 'resume-task', mode, task: { id, text, notes: notes || [], sessionId, sessionName, projectId, cwd } })
        .catch((error) => ({ ok: false, message: error.message }));
      audit?.record('task-orphan-resumed', { task: id, reason, mode, ok: result.ok, sessionName: result.sessionName });
      log.info(`task ${id}: ${reason}; ${mode} ${result.ok ? 'started' : `failed: ${result.message}`}`);
      handled.push({ id, action: mode, ok: result.ok });
    }
    return handled;
  }

  const timer = setInterval(() => tick().catch((error) => log.warn(error.message)), TICK_MS);
  timer.unref();
  return { tick };
}
