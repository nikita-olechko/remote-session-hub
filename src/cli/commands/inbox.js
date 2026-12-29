import { agentRequest } from '../../agent/hub/request.js';
import { currentSession } from '../../agent/sessions/current.js';

const USAGE = 'Usage: inbox send "<session name>" "<text>" | inbox read';

/** Sends to one session by name through the hub, or reads what the hub holds for this session. */
export default async function inbox({ positional }) {
  const [action, ...rest] = positional;
  const current = currentSession();
  if (action === 'send') {
    const [sessionName, ...words] = rest;
    const text = words.join(' ').trim();
    if (!sessionName || !text) throw new Error(USAGE);
    const sent = await agentRequest('/api/agent/inbox/send', { sessionName, message: text, from: current?.name || 'a connector session' });
    console.log(`Queued ${sent.id} for "${sent.sessionName}" on ${sent.machine}: ${sent.canMessage ? 'it is typed in when the session is free' : 'it has no terminal, so it reads it at its next turn or start'}.`);
    return;
  }
  if (action === 'read') {
    if (!current?.sessionId) throw new Error('Not running inside a Claude Code session');
    const { items } = await agentRequest('/api/agent/inbox/take', { sessionId: current.sessionId, via: 'turn' });
    console.log(items.length ? items.map((m) => `--- ${m.id} from ${m.from} at ${m.createdAt.slice(0, 16).replace('T', ' ')}\n${m.message}`).join('\n') : 'Nothing waiting');
    return;
  }
  throw new Error(USAGE);
}
