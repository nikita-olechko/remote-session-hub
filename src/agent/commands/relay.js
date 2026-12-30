import { createLogger } from '../../shared/log.js';
import { typeIntoConsole } from '../launch/console-input.js';
import { launchPromptSession } from '../launch/launcher.js';
import { findReceipt } from '../relay/receipt.js';
import { paths } from '../../shared/paths.js';
import { supportPreamble } from '../support/role.js';
import { connectorCommand } from '../context/tasks.js';
import { readConversation } from '../relay/transcript.js';
import { latestSession, liveSessionIn } from '../sessions/active.js';

const log = createLogger('agent');

/** Why the project's running session cannot take a typed message, or null when it can. */
const blocked = (live) => (!live.canMessage ? 'The running session has no terminal to type into'
  : live.waitingFor ? `The session is waiting for an answer in Claude Code: ${live.waitingFor}` : null);

async function startSupport(command, project, config, why) {
  const mainSession = command.mainSession || null;
  const prompt = mainSession ? `${supportPreamble(mainSession, connectorCommand(), project.path)}\n\n${command.message}` : command.message;
  const { name } = await launchPromptSession(project, config, { prompt, scheduled: false, label: command.label || '', mainSession });
  log.info(`relay ${command.from}: started "${name}"${why ? ` (${why})` : ''}`);
  return { ok: true, started: true, sessionName: name, message: `Started "${name}"${why ? ` because ${why.charAt(0).toLowerCase()}${why.slice(1)}` : ''}` };
}

/**
 * Types a relayed message into the project's running session, or starts one with it. With
 * `fallback`, a session that cannot take the message gets a new one started beside it; `newSession`
 * always starts one.
 */
export async function relayMessage(command, project, config) {
  const live = liveSessionIn(project.path);
  if (!live || command.newSession) return startSupport(command, project, config, null);
  const reason = blocked(live);
  if (reason) return command.fallback ? startSupport(command, project, config, reason) : { ok: false, message: `${reason}; open it in Claude Code` };
  await typeIntoConsole(live.pid, command.message);
  log.info(`relay ${command.from}: sent a message to "${live.name}"`);
  return { ok: true, started: false, sessionName: live.name, status: live.status, message: `Sent to "${live.name}"` };
}

/** The project's running session and, given a hand-off ref, which session received it. */
export async function relayCheck(command, project) {
  const live = liveSessionIn(project.path);
  return {
    ok: true,
    check: true,
    running: Boolean(live),
    session: live && { name: live.name, status: live.status, waitingFor: live.waitingFor, canMessage: live.canMessage },
    receipt: command.ref ? findReceipt(project.path, command.ref) || findReceipt(paths.support, command.ref) : undefined,
  };
}

/** The recent conversation of the project's current (or last) session. */
export async function relayConversation(command, project) {
  const live = liveSessionIn(project.path);
  const sessionId = live?.sessionId || latestSession(project.path)?.sessionId || null;
  return {
    ok: true,
    running: Boolean(live),
    status: live?.status || null,
    sessionId,
    messages: sessionId ? readConversation(project.path, sessionId) : [],
  };
}
