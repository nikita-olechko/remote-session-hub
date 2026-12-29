import { safeEqual } from '../auth/password.js';
import { HttpError, readJson, sendJson } from '../http/respond.js';

const MAX_MESSAGE_CHARS = 4000;

/**
 * Lets other apps talk to a project's session with a scoped token: send it a message (starting a
 * session when none runs) and read its recent conversation.
 */
export function relayRoutes({ config, registry }) {
  const relays = config.relays || [];

  function requireRelay(req) {
    const token = (req.headers.authorization || '').replace(/^Bearer /, '');
    const relay = token && relays.find((r) => safeEqual(token, r.token));
    if (!relay) throw new HttpError(401, 'Invalid relay token');
    return relay;
  }

  function target(relay, projectName) {
    if (!relay.projects.includes(projectName)) throw new HttpError(403, 'This token cannot reach that project');
    for (const machine of registry.list()) {
      const project = machine.projects.find((p) => p.name === projectName);
      if (!project) continue;
      if (!machine.online) throw new HttpError(409, `${machine.name} is offline`);
      return { machine, project };
    }
    throw new HttpError(404, 'Unknown project');
  }

  return {
    'POST /api/relay/message': async (req, res) => {
      const relay = requireRelay(req);
      const body = await readJson(req);
      const message = typeof body.message === 'string' ? body.message.trim() : '';
      if (!message) throw new HttpError(400, 'Write a message');
      if (message.length > MAX_MESSAGE_CHARS) throw new HttpError(400, `Messages are limited to ${MAX_MESSAGE_CHARS} characters`);
      const { machine, project } = target(relay, body.project);
      const result = await registry.dispatch(machine.id, { type: 'relay-message', projectId: project.id, message, from: relay.name });
      sendJson(res, result.ok ? 200 : 502, result);
    },

    'GET /api/relay/conversation': async (req, res) => {
      const relay = requireRelay(req);
      const projectName = new URL(req.url, 'http://x').searchParams.get('project');
      const { machine, project } = target(relay, projectName);
      const result = await registry.dispatch(machine.id, { type: 'relay-conversation', projectId: project.id });
      sendJson(res, result.ok ? 200 : 502, result);
    },
  };
}
