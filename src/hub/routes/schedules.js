import { predictWindows } from '../../scheduler/predict.js';
import { loadConfig } from '../../shared/config.js';
import { HttpError, readJson, sendJson } from '../http/respond.js';
import { EDITABLE, parseTaskInput } from '../schedules/store.js';
import { asapRunAt } from '../schedules/usage-monitor.js';

function parseOrThrow(input) {
  try {
    return parseTaskInput(input);
  } catch (error) {
    throw new HttpError(400, error.message);
  }
}

export function scheduleRoutes({ store, registry, runner, usage, attachments, requireSession }) {
  /** Task fields from a request; an ASAP task's time is its current estimate. */
  async function fields(body) {
    const runAt = body.asap === true ? asapRunAt(await usage.get()).toISOString() : body.runAt;
    const parsed = parseOrThrow({ ...body, runAt });
    if (!parsed.attachments.every(attachments.has)) throw new HttpError(400, 'An attached image is no longer available; remove it and add it again');
    return parsed;
  }

  /** Machine and project names for a task, checked against what the machine last reported. */
  function target(machineId, projectId) {
    const machine = registry.list().find((m) => m.id === machineId);
    if (!machine) throw new HttpError(404, 'Unknown machine');
    const project = machine.projects.find((p) => p.id === projectId);
    if (!project) throw new HttpError(404, 'Unknown project');
    return { machineId, machineName: machine.name, projectId, projectName: project.name };
  }

  /** A running session on a machine that can receive typed messages. */
  function messageTarget(machineId, sessionId) {
    const machine = registry.list().find((m) => m.id === machineId);
    if (!machine) throw new HttpError(404, 'Unknown machine');
    const session = machine.sessions.find((s) => s.id === sessionId);
    if (!session) throw new HttpError(404, 'That session is no longer running');
    if (!session.canMessage) throw new HttpError(409, 'That session has no terminal to type into (it was started by a Remote Control server)');
    return {
      machineId, machineName: machine.name, projectId: session.projectId, projectName: session.projectName, sessionId, sessionName: session.name,
    };
  }

  function editable(id) {
    const task = store.get(id);
    if (!task) throw new HttpError(404, 'Task not found');
    if (!EDITABLE.has(task.status)) throw new HttpError(409, 'This task has already started');
    return task;
  }

  return {
    'GET /api/schedules': (req, res) => {
      requireSession(req);
      sendJson(res, 200, { tasks: store.list() });
    },

    'GET /api/usage': async (req, res) => {
      requireSession(req);
      const { error, available, availableAt, fiveHour, sevenDay } = await usage.get();
      if (error) return sendJson(res, 200, { known: false });
      const windows = predictWindows(fiveHour, loadConfig().scheduler);
      sendJson(res, 200, { known: true, available, availableAt, fiveHour, sevenDay, windows });
    },

    'POST /api/schedules': async (req, res) => {
      requireSession(req);
      const body = await readJson(req);
      const where = body.kind === 'message' ? messageTarget(body.machineId, body.sessionId) : target(body.machineId, body.projectId);
      const task = store.create({ ...where, ...(await fields(body)), note: null });
      runner.tick();
      sendJson(res, 200, { task });
    },

    'POST /api/schedules/update': async (req, res) => {
      requireSession(req);
      const body = await readJson(req);
      const task = editable(body.id);
      const kind = task.kind || 'session';
      const projectId = body.projectId || task.projectId;
      const moved = kind === 'message' || projectId === task.projectId ? {} : target(task.machineId, projectId);
      const updated = store.update(task.id, { ...moved, ...(await fields({ ...body, kind })), status: 'scheduled', result: null, note: null });
      runner.tick();
      sendJson(res, 200, { task: updated });
    },

    'POST /api/schedules/delete': async (req, res) => {
      requireSession(req);
      const { id } = await readJson(req);
      if (!store.remove(id)) throw new HttpError(404, 'Task not found');
      sendJson(res, 200, { ok: true });
    },
  };
}
