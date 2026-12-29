import { createMachineApproval } from '../auth/machine-approval.js';
import { safeEqual } from '../auth/password.js';
import { HttpError, readJson, sendJson } from '../http/respond.js';
import { agentScheduleRoutes } from './agent-schedules.js';
import { agentTodoRoutes } from './todos.js';

const MACHINE_ID = /^[a-z0-9][a-z0-9-]{0,62}$/;
const MAX_MESSAGE_CHARS = 4000;

export function agentRoutes({ config, registry, todos, store, runner, approval = createMachineApproval(config) }) {
  const requireToken = (req) => {
    const token = (req.headers.authorization || '').replace(/^Bearer /, '');
    if (!safeEqual(token, config.agentToken)) throw new HttpError(401, 'Invalid agent token');
  };

  /** Agent token plus, once MFA is set up, an approved machine id and its machine key. */
  const requireAgent = (req, id = req.headers['x-machine-id']) => {
    requireToken(req);
    if (!approval.isApproved(String(id || ''), req.headers['x-machine-key'])) {
      throw new HttpError(401, 'Machine not approved; run init-agent with --totp <code>');
    }
  };

  function findProject(projectName) {
    for (const machine of registry.list()) {
      const project = machine.projects.find((p) => p.name === projectName);
      if (!project) continue;
      if (!machine.online) throw new HttpError(409, `${machine.name} is offline`);
      return { machine, project };
    }
    throw new HttpError(404, 'Unknown project');
  }

  return {
    ...(todos && agentTodoRoutes({ todos, registry, requireAgent })),
    ...(store && agentScheduleRoutes({ store, registry, runner, requireAgent })),

    // Lets any agent message another machine's project session directly, the same way the
    // relay API lets external apps do it, but trusted via the shared agent token instead of
    // a per-app relay token (every connector-managed machine is equally trusted).
    'POST /api/agent/message': async (req, res) => {
      requireAgent(req);
      const body = await readJson(req);
      const message = typeof body.message === 'string' ? body.message.trim() : '';
      if (!message) throw new HttpError(400, 'Write a message');
      if (message.length > MAX_MESSAGE_CHARS) throw new HttpError(400, `Messages are limited to ${MAX_MESSAGE_CHARS} characters`);
      const { machine, project } = findProject(body.project);
      const label = typeof body.label === 'string' ? body.label.slice(0, 120) : '';
      const result = await registry.dispatch(machine.id, {
        type: 'relay-message', projectId: project.id, message, from: body.from || 'another agent',
        label, fallback: body.fallback === true, newSession: body.newSession === true,
        mainSession: typeof body.mainSession === 'string' ? body.mainSession.slice(0, 120) : null,
      });
      sendJson(res, result.ok ? 200 : 502, { ...result, machine: machine.name });
    },

    // Every machine with its projects and running sessions, so a session can find where work belongs.
    'POST /api/agent/projects': async (req, res) => {
      requireAgent(req);
      const machines = registry.list().map((m) => ({
        name: m.name,
        online: m.online,
        projects: m.projects.map((p) => p.name),
        sessions: (m.sessions || []).map((s) => ({ name: s.name, project: s.projectName || null, status: s.status || null })),
      }));
      sendJson(res, 200, { machines });
    },

    // Whether a project's session is running and, given a hand-off ref, which session received it.
    'POST /api/agent/session-check': async (req, res) => {
      requireAgent(req);
      const body = await readJson(req);
      const ref = typeof body.ref === 'string' && /^h-[0-9a-f]{8}$/.test(body.ref) ? body.ref : null;
      const { machine, project } = findProject(body.project);
      const result = await registry.dispatch(machine.id, { type: 'relay-check', projectId: project.id, ref });
      sendJson(res, result.ok ? 200 : 502, { ...result, machine: machine.name, online: machine.online });
    },

    'POST /api/agent/register': async (req, res) => {
      requireToken(req);
      const body = await readJson(req);
      if (!MACHINE_ID.test(body.id || '')) throw new HttpError(400, 'Invalid machine id');
      const { status, key } = approval.register(body.id, body.totp);
      if (status === 'blocked') throw new HttpError(429, 'Too many wrong codes, try again later');
      if (status === 'invalid') throw new HttpError(401, body.totp ? 'Wrong or expired authenticator code' : 'This hub requires --totp <authenticator code>');
      sendJson(res, 200, { ok: true, mfa: approval.required(), machineKey: key });
    },

    'POST /api/agent/poll': async (req, res) => {
      const body = await readJson(req);
      requireAgent(req, body.id);
      if (!MACHINE_ID.test(body.id || '')) throw new HttpError(400, 'Invalid machine id');
      const commands = await registry.poll(body);
      if (res.destroyed) registry.requeue(body.id, commands);
      else sendJson(res, 200, { commands });
    },

    'POST /api/agent/result': async (req, res) => {
      requireAgent(req);
      registry.complete(await readJson(req));
      sendJson(res, 200, { ok: true });
    },
  };
}
