import path from 'node:path';
import { repoRoot } from '../../shared/paths.js';

/** The connector CLI as a session runs it. */
export const connectorCommand = () => `node "${path.join(repoRoot, 'src', 'cli', 'index.js').split(path.sep).join('/')}"`;

/** The command a session runs to log and finish tasks on the connector's Tasks page. */
export const taskCommand = () => `${connectorCommand()} task`;

export function composeTaskInstructions(command = taskCommand()) {
  return [
    '## Tasks',
    'The user tracks the work going on in all their sessions on the connector\'s Tasks page. Keep this session\'s entries current:',
    `- When the user gives you a task, log it before starting: \`${command} add "Add docs page"\`. Ideally 2 to 5 words, at most one short sentence. One entry per distinct task; skip quick questions.`,
    `- As a task progresses, record where it stands so a later session can pick it up if this one ends: \`${command} note <id> "Done: draft sent. Next: section 2. Decided: keep the old API. Waiting on: review. Approvals: none"\`. Use those five parts (leave out empty ones). Note at milestones, at every hand-off, at every decision you made without asking, and before ending a turn while waiting.`,
    `- When a task is finished, cross it off with a one-line summary: \`${command} done <id> "Shipped the docs page"\` (the id is printed when you add it). If it cannot be finished, \`${command} fail <id> "<why>"\`. If it is no longer relevant (the user dropped it, or it was logged by mistake), delete it instead of marking it done: \`${command} delete <id> "<why>"\`.`,
    `- Waiting on the user (sign-in, code, approval, plan): \`${command} wait <id> "<what>"\`. Waiting on another task: \`${command} block <id> --on <other id>\`; the hub reopens it and wakes this session when that task closes. \`${command} open <id>\` clears either.`,
    `- If you are asked to continue a task another session logged, run \`${command} pick <id>\` first: it hands the task to this session and prints its notes.`,
    `- \`${command} list\` shows this session's open tasks; add \`--all\` to see every session's. \`${command} show <id>\` shows one task, its notes and what is blocked on it.`,
  ].join('\n');
}
