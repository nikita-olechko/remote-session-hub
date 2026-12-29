import { HttpError, readJson, sendJson } from '../http/respond.js';

const RESUME_MODES = ['resume', 'new'];

/** Owner routes for the Tasks page. */
export function todoRoutes({ todos, registry, requireSession }) {
  const findTodo = (id) => {
    const item = todos.get(String(id || ''));
    if (!item) throw new HttpError(404, 'Task not found');
    return item;
  };

  return {
    'GET /api/todos': (req, res) => {
      requireSession(req);
      sendJson(res, 200, { items: todos.list() });
    },

    'POST /api/todos/status': async (req, res) => {
      requireSession(req);
      const { id, status, note } = await readJson(req);
      const item = todos.setStatus(findTodo(id).id, status, note);
      sendJson(res, 200, { item });
    },

    'POST /api/todos/delete': async (req, res) => {
      requireSession(req);
      const { id } = await readJson(req);
      if (!todos.remove(String(id || ''))) throw new HttpError(404, 'Task not found');
      sendJson(res, 200, { ok: true });
    },

    /** Starts a session for the task: its old chat reopened (`resume`) or a fresh one given its notes (`new`). */
    'POST /api/todos/resume': async (req, res) => {
      requireSession(req);
      const { id, mode } = await readJson(req);
      const item = findTodo(id);
      if (!RESUME_MODES.includes(mode)) throw new HttpError(400, 'Unknown resume mode');
      const machine = registry.list().find((m) => m.id === item.machineId);
      if (!machine) throw new HttpError(404, 'The task’s machine is no longer registered');
      if (!machine.online) throw new HttpError(409, `${machine.name} is offline`);
      if (!item.projectId && !item.cwd) throw new HttpError(409, 'The task has no folder to start in');
      const { id: taskId, text, notes, sessionId, sessionName, projectId, cwd } = item;
      const task = { id: taskId, text, notes: notes || [], sessionId, sessionName, projectId, cwd };
      const result = await registry.dispatch(machine.id, { type: 'resume-task', mode, task });
      sendJson(res, result.ok ? 200 : 502, result);
    },
  };
}

/** Routes sessions use, through the CLI, to log, note and finish their tasks. */
export function agentTodoRoutes({ todos, registry, requireAgent }) {
  const machineName = (id) => registry.list().find((m) => m.id === id)?.name || id;
  const ownedBy = (item, body) => !body.sessionId || !item.sessionId || item.sessionId === body.sessionId;

  const ownTodo = (body) => {
    const item = todos.get(String(body.id || ''));
    if (!item) throw new HttpError(404, 'Task not found');
    if (!ownedBy(item, body)) {
      throw new HttpError(403, `Task ${item.id} belongs to session "${item.sessionName || item.sessionId}"; run "task pick ${item.id}" to take it over`);
    }
    return item;
  };

  return {
    'POST /api/agent/todos/add': async (req, res) => {
      requireAgent(req);
      const body = await readJson(req);
      const machineId = String(req.headers['x-machine-id'] || '');
      try {
        sendJson(res, 200, { item: todos.add({ ...body, machineId, machineName: machineName(machineId) }) });
      } catch (error) {
        throw new HttpError(400, error.message);
      }
    },

    'POST /api/agent/todos/list': async (req, res) => {
      requireAgent(req);
      const body = await readJson(req);
      const open = todos.list().filter((t) => t.status === 'open');
      sendJson(res, 200, { items: body.all ? open : open.filter((t) => body.sessionId && t.sessionId === body.sessionId) });
    },

    'POST /api/agent/todos/show': async (req, res) => {
      requireAgent(req);
      const body = await readJson(req);
      const item = todos.get(String(body.id || ''));
      if (!item) throw new HttpError(404, 'Task not found');
      sendJson(res, 200, { item });
    },

    'POST /api/agent/todos/note': async (req, res) => {
      requireAgent(req);
      const body = await readJson(req);
      const item = ownTodo(body);
      try {
        sendJson(res, 200, { item: todos.addNote(item.id, body.note) });
      } catch (error) {
        throw new HttpError(400, error.message);
      }
    },

    'POST /api/agent/todos/pick': async (req, res) => {
      requireAgent(req);
      const body = await readJson(req);
      const item = todos.get(String(body.id || ''));
      if (!item) throw new HttpError(404, 'Task not found');
      const assigned = body.sessionId ? todos.assign(item.id, body) : item;
      sendJson(res, 200, { item: item.status === 'done' ? todos.setStatus(item.id, 'open') : assigned });
    },

    'POST /api/agent/todos/done': async (req, res) => {
      requireAgent(req);
      const body = await readJson(req);
      const item = ownTodo(body);
      sendJson(res, 200, { item: todos.setStatus(item.id, 'done', body.note) });
    },
  };
}
