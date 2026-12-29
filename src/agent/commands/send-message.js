import { createLogger } from '../../shared/log.js';
import { withAttachments } from '../attachments/receive.js';
import { typeIntoConsole } from '../launch/console-input.js';
import { findLiveSession } from '../sessions/active.js';

const log = createLogger('agent');

/**
 * Sends a scheduled message into a running terminal session by typing it there. A session that
 * is waiting on a question or permission prompt is retried later, so the text can't answer it.
 */
export async function sendMessage(command) {
  const session = findLiveSession(command.sessionId);
  if (!session) return { ok: false, message: 'That session is no longer running' };
  if (!session.canMessage) return { ok: false, message: 'That session has no terminal to type into (it was started by a Remote Control server)' };
  if (session.waitingFor) return { ok: false, retry: true, message: `Waiting for the session to finish: ${session.waitingFor}` };
  await typeIntoConsole(session.pid, withAttachments(command.message, command.attachments));
  log.info(`sent a scheduled message to "${session.name}" (pid ${session.pid})`);
  return { ok: true, sessionName: session.name, message: `Sent to "${session.name}"` };
}
