import { createLogger } from '../../shared/log.js';
import { withAttachments } from '../attachments/receive.js';
import { launchPromptSession } from '../launch/launcher.js';
import { findRunning, stopProcess, stopRunning } from '../launch/running.js';
import { latestSession } from '../sessions/active.js';

const log = createLogger('agent');

/** Closes what holds the folder; returns the chat to resume when its context is carried over. */
async function closeFolder(project, carryContext) {
  const carried = carryContext ? latestSession(project.path) : null;
  const running = findRunning(project);
  if (running) await stopRunning(project, running);
  if (carried?.pid && carried.pid !== running?.pid) await stopProcess(carried.pid);
  return { closed: running?.name || running?.kind || null, resume: carried?.sessionId || null };
}

/** Starts a scheduled prompt's session, first closing the folder when the task asks to. */
export async function runPrompt(command, project, config) {
  const { closed, resume } = command.closeExisting ? await closeFolder(project, command.carryContext) : {};
  const { name, via } = await launchPromptSession(project, config, { prompt: withAttachments(command.prompt, command.attachments), effort: command.effort, resume, label: command.label });
  log.info(`started scheduled prompt "${name}" in ${project.path} via ${via}${closed ? ` after closing "${closed}"` : ''}${resume ? ` resuming ${resume}` : ''}`);
  const notes = [closed && `closed "${closed}"`, resume && 'carried over its chat'].filter(Boolean);
  return { ok: true, sessionName: name, message: `Started "${name}" with the scheduled prompt in a new ${via}${notes.length ? ` (${notes.join(', ')})` : ''}` };
}
