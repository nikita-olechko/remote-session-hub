import { TASK_STATUSES, isActive, isClosed } from '../../shared/task-status.js';
import { HttpError, readJson, sendJson } from '../http/respond.js';
import { findProject } from '../machines/find-project.js';

const RESUME_MODES = ['resume', 'new'];
const MAX_MESSAGE_CHARS = 4000;

/** Owner routes for the Tasks page. */
export function todoRoutes({ todos, registry, requireSession, links, audit }) {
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
      if (!TASK_STATUSES.includes(status)) throw new HttpError(400, 'Unknown status');
      const item = todos.setStatus(findTodo(id).id, status, note);
      audit?.record('task-status', { task: item.id, status: item.status, by: 'owner' });
      if (isClosed(item)) links?.closed(item, note);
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
      audit?.record('task-resumed', { task: taskId, mode, by: 'owner', ok: result.ok });
      sendJson(res, result.ok ? 200 : 502, result);
    },
  };
}

/** The lines a hand-off message ends with, telling the receiver which task it now owns. */
export const handoffTaskLines = (child, parent, cli = 'task') => [
  '',
  `This hand-off is task ${child.id} on the Tasks page. First run \`${cli} pick ${child.id}\` to own it.`,
  `When your part is finished run \`${cli} done ${child.id} "<result in one or two sentences>"\` (or \`${cli} fail ${child.id} "<why>"\`).`,
  parent ? `The hub then wakes task ${parent.id} in "${parent.sessionName || 'the sending session'}", which is blocked on this, so it resumes without the user. Still send it the full result yourself.` : null,
].filter((l) => l !== null).join('\n');

/** Routes sessions use, through the CLI, to log, note, hand off and finish their tasks. */
export function agentTodoRoutes({ todos, registry, requireAgent, links, audit, autonomy, inbox }) {
  const machineName = (id) => registry.list().find((m) => m.id === id)?.name || id;
  const ownedBy = (item, body) => !body.sessionId || !item.sessionId || item.sessionId === body.sessionId;

  const ownTodo = (body, id = body.id) => {
    const item = todos.get(String(id || ''));
    if (!item) throw new HttpError(404, 'Task not found');
    if (!ownedBy(item, body)) {
      throw new HttpError(403, `Task ${item.id} belongs to session "${item.sessionName || item.sessionId}"; run "task pick ${item.id}" to take it over`);
    }
    return item;
  };

  const setStatus = (item, status, note, extra) => {
    const updated = todos.setStatus(item.id, status, note, extra);
    audit?.record('task-status', { task: updated.id, status: updated.status, blockedOn: updated.blockedOn, waitingOn: updated.waitingOn });
    if (isClosed(updated)) links?.closed(updated, note);
    return updated;
  };

  return {
    'POST /api/agent/todos/add': async (req, res) => {
      requireAgent(req);
      const body = await readJson(req);
      const machineId = String(req.headers['x-machine-id'] || '');
      try {
        const item = todos.add({ ...body, machineId, machineName: machineName(machineId), parentId: null, rootId: null, hops: 0 });
        audit?.record('task-added', { task: item.id, text: item.text, sessionName: item.sessionName });
        sendJson(res, 200, { item });
      } catch (error) {
        throw new HttpError(400, error.message);
      }
    },

    'POST /api/agent/todos/list': async (req, res) => {
      requireAgent(req);
      const body = await readJson(req);
      const active = todos.list().filter(isActive);
      sendJson(res, 200, { items: body.all ? active : active.filter((t) => body.sessionId && t.sessionId === body.sessionId) });
    },

    'POST /api/agent/todos/show': async (req, res) => {
      requireAgent(req);
      const body = await readJson(req);
      const item = todos.get(String(body.id || ''));
      if (!item) throw new HttpError(404, 'Task not found');
      sendJson(res, 200, { item, waiters: todos.waitersOf(item.id).map((t) => t.id) });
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
      const previous = { sessionId: item.sessionId, sessionName: item.sessionName };
      const machineId = String(req.headers['x-machine-id'] || '');
      if (body.sessionId) {
        todos.assign(item.id, body);
        todos.update(item.id, { machineId, machineName: machineName(machineId), ...(body.cwd && { cwd: body.cwd }), ...(body.projectId && { projectId: body.projectId }) });
      }
      const picked = isClosed(item) ? todos.setStatus(item.id, 'open') : todos.get(item.id);
      audit?.record('task-picked', { task: item.id, sessionName: body.sessionName, from: previous.sessionName });
      if (body.sessionId) links?.picked(picked, previous);
      sendJson(res, 200, { item: picked });
    },

    'POST /api/agent/todos/done': async (req, res) => {
      requireAgent(req);
      const body = await readJson(req);
      sendJson(res, 200, { item: setStatus(ownTodo(body), 'done', body.note) });
    },

    /** Deletes a task that is no longer relevant; one other tasks wait on must be closed instead, so they are woken. */
    'POST /api/agent/todos/delete': async (req, res) => {
      requireAgent(req);
      const body = await readJson(req);
      const item = ownTodo(body);
      const waiters = todos.waitersOf(item.id);
      if (waiters.length) throw new HttpError(409, `Tasks ${waiters.map((t) => t.id).join(', ')} are blocked on ${item.id}; close it with done or fail instead`);
      todos.remove(item.id);
      audit?.record('task-deleted', { task: item.id, text: item.text, why: typeof body.note === 'string' ? body.note.slice(0, 200) : null, sessionName: body.sessionName });
      sendJson(res, 200, { ok: true, item });
    },

    'POST /api/agent/todos/fail': async (req, res) => {
      requireAgent(req);
      const body = await readJson(req);
      if (!body.note) throw new HttpError(400, 'Say why it failed');
      sendJson(res, 200, { item: setStatus(ownTodo(body), 'failed', body.note) });
    },

    'POST /api/agent/todos/wait': async (req, res) => {
      requireAgent(req);
      const body = await readJson(req);
      if (!body.waitingOn) throw new HttpError(400, 'Say what the task is waiting on');
      sendJson(res, 200, { item: setStatus(ownTodo(body), 'waiting', body.note, { waitingOn: body.waitingOn }) });
    },

    'POST /api/agent/todos/block': async (req, res) => {
      requireAgent(req);
      const body = await readJson(req);
      const item = ownTodo(body);
      const on = todos.get(String(body.on || ''));
      if (!on) throw new HttpError(404, 'The task it is blocked on was not found');
      if (on.id === item.id) throw new HttpError(400, 'A task cannot be blocked on itself');
      if (isClosed(on)) throw new HttpError(409, `Task ${on.id} is already ${on.status}`);
      sendJson(res, 200, { item: setStatus(item, 'blocked', body.note, { blockedOn: on.id }) });
    },

    'POST /api/agent/todos/open': async (req, res) => {
      requireAgent(req);
      const body = await readJson(req);
      sendJson(res, 200, { item: setStatus(ownTodo(body), 'open', body.note) });
    },

    /**
     * Hands work to another project's session as a task of its own: the sender's task is blocked on
     * it and woken when it closes. Refused past the chain caps or while paused; queued when the
     * target machine is offline.
     */
    'POST /api/agent/todos/handoff': async (req, res) => {
      requireAgent(req);
      const body = await readJson(req);
      const text = typeof body.message === 'string' ? body.message.trim() : '';
      if (!text) throw new HttpError(400, 'Write the hand-off message');
      const parent = body.parentId ? ownTodo(body, body.parentId) : null;
      const hops = (parent?.hops || 0) + 1;
      const rootId = parent ? parent.rootId || parent.id : null;
      const refusal = autonomy?.checkHandoff({ hops, perRoot: rootId ? todos.descendantsOf(rootId).length : 0 });
      if (refusal) {
        audit?.record('handoff-refused', { task: parent?.id, project: body.project, reason: refusal });
        throw new HttpError(429, refusal);
      }
      const { machine, project } = findProject(registry, body.project, body.machine || null);
      const child = todos.add({
        text: body.text || text.split('\n').find((l) => l.trim() && !l.startsWith('['))?.slice(0, 80) || 'Hand-off',
        machineId: machine.id, machineName: machine.name, projectId: project.id, projectName: project.name,
        parentId: parent?.id || null, rootId: rootId || parent?.id || null, hops, ref: body.ref,
      });
      if (parent) setStatus(parent, 'blocked', `Handed off to ${project.name} on ${machine.name} as task ${child.id}`, { blockedOn: child.id });
      const message = `${text}\n${handoffTaskLines(child, parent, body.cli || 'task')}`;
      if (message.length > MAX_MESSAGE_CHARS) throw new HttpError(400, `Messages are limited to ${MAX_MESSAGE_CHARS} characters`);
      audit?.record('handoff', { task: child.id, parent: parent?.id, project: project.name, machine: machine.name, ref: body.ref, hops });

      const queue = (why) => {
        inbox.add({ machineId: machine.id, projectId: project.id, projectName: project.name, message, from: body.from, ref: body.ref });
        audit?.record('handoff-queued', { task: child.id, machine: machine.name, reason: why });
        sendJson(res, 202, { ok: true, queued: true, task: child, machine: machine.name, message: `${why}; the hub holds the hand-off and delivers it when it can` });
      };
      if (!machine.online) return queue(`${machine.name} is offline`);
      const result = await registry.dispatch(machine.id, {
        type: 'relay-message', projectId: project.id, message, from: body.from || 'another agent',
        label: typeof body.label === 'string' ? body.label.slice(0, 120) : '', fallback: true, newSession: body.newSession === true,
        mainSession: typeof body.mainSession === 'string' ? body.mainSession.slice(0, 120) : null,
      });
      audit?.record('message', { task: child.id, project: project.name, machine: machine.name, ok: result.ok, sessionName: result.sessionName, ref: body.ref });
      if (!result.ok) return queue(result.message || `${machine.name} did not take it`);
      sendJson(res, 200, { ...result, task: child, machine: machine.name });
    },
  };
}
