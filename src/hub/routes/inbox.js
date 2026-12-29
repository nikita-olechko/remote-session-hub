import { HttpError, readJson, sendJson } from '../http/respond.js';
import { findSession, notifySession } from '../inbox/notify.js';

const MAX_MESSAGE_CHARS = 4000;

/** Routes sessions and their hooks use to send to a session by name and to collect what waits for them. */
export function agentInboxRoutes({ inbox, registry, audit, autonomy, requireAgent }) {
  return {
    /** Hands a session the messages held for it and marks them delivered (hooks call this). */
    'POST /api/agent/inbox/take': async (req, res) => {
      requireAgent(req);
      const body = await readJson(req);
      const via = body.via === 'session-start' ? 'session-start' : 'turn';
      const items = inbox.take(String(body.sessionId || ''), via);
      for (const m of items) audit?.record('inbox-delivered', { id: m.id, via, sessionName: m.sessionName, task: m.resumeTask });
      sendJson(res, 200, { items: items.map(({ id, message, from, createdAt }) => ({ id, message, from, createdAt })) });
    },

    /** Queues a message for one session by name, delivered however that session can take it. */
    'POST /api/agent/inbox/send': async (req, res) => {
      requireAgent(req);
      const body = await readJson(req);
      const message = typeof body.message === 'string' ? body.message.trim() : '';
      if (!message) throw new HttpError(400, 'Write a message');
      if (message.length > MAX_MESSAGE_CHARS) throw new HttpError(400, `Messages are limited to ${MAX_MESSAGE_CHARS} characters`);
      if (!registry) throw new HttpError(500, 'No registry');
      const target = findSession(registry, { sessionName: body.sessionName });
      if (!target) throw new HttpError(404, `No running session is named "${body.sessionName}"; check projects --sessions`);
      const refusal = autonomy?.state().paused ? 'Hand-offs and automatic wake-ups are paused on the Tasks page' : null;
      if (refusal) throw new HttpError(429, refusal);
      const item = notifySession({ inbox, registry, audit }, {
        sessionId: target.session.id, message: `[Message from "${body.from || 'another session'}"]\n${message}`, from: body.from, event: 'inbox-sent',
      });
      sendJson(res, 200, { ok: true, id: item.id, sessionName: target.session.name, machine: target.machine.name, canMessage: target.session.canMessage === true });
    },
  };
}

/** Owner view of held messages, for the Tasks page. */
export function inboxRoutes({ inbox, requireSession }) {
  return {
    'GET /api/inbox': (req, res) => {
      requireSession(req);
      sendJson(res, 200, { items: inbox.list().slice(-100).reverse() });
    },
  };
}
