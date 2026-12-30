import path from 'node:path';
import { paths } from '../../shared/paths.js';

/** Environment variable naming the main session a support session works for. */
export const MAIN_SESSION_ENV = 'SESSION_HUB_MAIN_SESSION';

/** Environment variable naming the project folder a support session works on; it runs from the support folder. */
export const PROJECT_DIR_ENV = 'SESSION_HUB_PROJECT_DIR';

/** The project folder this process works on: a support session's project, else `cwd`. */
export const projectDirOf = (cwd, env = process.env) => env[PROJECT_DIR_ENV] || cwd;

const clean = (s) => (s || '').replace(/[^A-Za-z0-9 ._()@-]+/g, '').replace(/\s+/g, ' ').trim();

/** "support - <main session> - <device>": the prefix groups support sessions together in session lists. */
export const supportSessionName = (mainSession, machineName) => ['support', clean(mainSession) || 'session', clean(machineName)].filter(Boolean).join(' - ');

/** The main session this process answers to: the one a support session works for, else the current one. */
export const mainSessionOf = (currentName, env = process.env) => env[MAIN_SESSION_ENV] || currentName || null;

/** Flag file a support session leaves before closing itself, so its terminal closes without a prompt. */
export const closeFlag = (pid) => path.join(paths.sessions, `close-${pid}.flag`);

/** Opening lines of a support session's first prompt: who it answers to and how it ends. */
export function supportPreamble(mainSession, cli, projectDir = null) {
  return [
    `You are a support session working for the main session "${mainSession}". The user does not watch support sessions and should not need to talk to you.`,
    projectDir && `- You run from the shared support folder, so the Claude apps list you under "support". Your project is \`${projectDir}\` (added to this session): work there, e.g. \`cd\` into it first or use \`git -C\`.`,
    `- Questions, approvals you need, and results all go to "${mainSession}": SendMessage to that name (ListAgents shows it), or \`${cli} inbox send "${mainSession}" "<text>"\` if it is not listed. Wait for its answer; never ask the user directly.`,
    `- You may start further support sessions with \`${cli} message <project> "<text>" --new\`. They also answer to "${mainSession}", not to you.`,
    `- If the hand-off names a task id, run \`${cli} task pick <id>\` first and \`${cli} task done <id> "<result>"\` when finished; the hub then wakes the task waiting on it.`,
    `- When your part is done, send the result to "${mainSession}", cross off your task, then close this session with \`${cli} close-session\`.`,
  ].filter(Boolean).join('\n');
}
