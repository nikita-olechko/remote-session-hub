import { HttpError, readJson, sendJson } from '../http/respond.js';
import { notifySession } from '../inbox/notify.js';

const grantedMessage = (a) => [
  `[Approval ${a.id} granted by the user on the Tasks page]`,
  `It covers exactly: "${a.action}"${a.expiresAt ? ` (until ${a.expiresAt.slice(0, 16).replace('T', ' ')} UTC, once)` : ''}.`,
  `Confirm with \`approval check ${a.id}\`, act only within that text, then run \`approval use ${a.id}\`.${a.taskId ? ` Carry on with task ${a.taskId}.` : ''}`,
].join('\n');

const rejectedMessage = (a) => `[Approval ${a.id} rejected by the user on the Tasks page]\nDo not do: "${a.action}". Note it on the task${a.taskId ? ` ${a.taskId}` : ''} and carry on with whatever does not depend on it, or ask how to proceed.`;

/** Owner routes: see approval requests and grant or reject them. */
export function approvalRoutes({ approvals, todos, inbox, registry, audit, requireSession }) {
  return {
    'GET /api/approvals': (req, res) => {
      requireSession(req);
      sendJson(res, 200, { items: approvals.list() });
    },

    'POST /api/approvals/decide': async (req, res) => {
      requireSession(req);
      const { id, approve, action } = await readJson(req);
      const item = approvals.decide(String(id || ''), { approve: approve === true, action });
      if (!item) throw new HttpError(409, 'That approval is no longer waiting for a decision');
      audit.record(item.status === 'granted' ? 'approval-granted' : 'approval-rejected', { approval: item.id, action: item.action, task: item.taskId });
      const task = item.taskId && todos.get(item.taskId);
      if (task?.status === 'waiting') todos.setStatus(task.id, 'open', `Approval ${item.id} ${item.status}`);
      const message = item.status === 'granted' ? grantedMessage(item) : rejectedMessage(item);
      notifySession({ inbox, registry, audit }, {
        sessionId: item.sessionId, sessionName: item.sessionName, machineId: item.machineId,
        projectId: task?.projectId, message, resumeTask: task?.id, event: 'approval-notice',
      });
      if (item.doer && item.doer !== item.sessionName) notifySession({ inbox, registry, audit }, { sessionName: item.doer, message, event: 'approval-notice' });
      sendJson(res, 200, { item });
    },
  };
}

/** Routes sessions use to request, check and use approvals. They cannot grant one. */
export function agentApprovalRoutes({ approvals, todos, registry, audit, requireAgent }) {
  const machineName = (id) => registry.list().find((m) => m.id === id)?.name || id;

  return {
    'POST /api/agent/approvals/request': async (req, res) => {
      requireAgent(req);
      const body = await readJson(req);
      const machineId = String(req.headers['x-machine-id'] || '');
      let item;
      try {
        item = approvals.request({ ...body, machineId, machineName: machineName(machineId) });
      } catch (error) {
        throw new HttpError(400, error.message);
      }
      const task = item.taskId && todos.get(item.taskId);
      if (task) todos.setStatus(task.id, 'waiting', null, { waitingOn: `the user: approval ${item.id}` });
      audit.record('approval-requested', { approval: item.id, action: item.action, sessionName: item.sessionName, task: item.taskId });
      sendJson(res, 200, { item });
    },

    'POST /api/agent/approvals/check': async (req, res) => {
      requireAgent(req);
      const body = await readJson(req);
      const item = approvals.get(String(body.id || ''));
      if (!item) throw new HttpError(404, 'No such approval');
      audit.record('approval-checked', { approval: item.id, status: item.status, sessionName: body.sessionName });
      sendJson(res, 200, { item, valid: item.status === 'granted' });
    },

    'POST /api/agent/approvals/use': async (req, res) => {
      requireAgent(req);
      const body = await readJson(req);
      const item = approvals.use(String(body.id || ''), { ...body, machineId: String(req.headers['x-machine-id'] || '') });
      if (!item) throw new HttpError(409, 'That approval is not granted, or was already used or expired');
      audit.record('approval-used', { approval: item.id, sessionName: body.sessionName });
      sendJson(res, 200, { item });
    },

    'POST /api/agent/approvals/list': async (req, res) => {
      requireAgent(req);
      const machineId = String(req.headers['x-machine-id'] || '');
      sendJson(res, 200, { items: approvals.list().filter((a) => (a.status === 'pending' || a.status === 'granted') && a.machineId === machineId) });
    },
  };
}
