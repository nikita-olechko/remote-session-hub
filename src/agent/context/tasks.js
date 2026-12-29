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
    `- As a task progresses, record where it stands so a later session can pick it up if this one ends: \`${command} note <id> "Draft sent; waiting on review of section 2"\`. Note what is done, what is left, and anything decided; a few sentences at most. Note at milestones and before stopping mid-task.`,
    `- When a task is finished, cross it off with a one-line summary: \`${command} done <id> "Shipped the docs page"\` (the id is printed when you add it).`,
    `- If you are asked to continue a task another session logged, run \`${command} pick <id>\` first: it hands the task to this session and prints its notes.`,
    `- \`${command} list\` shows this session's open tasks; add \`--all\` to see every session's.`,
  ].join('\n');
}
