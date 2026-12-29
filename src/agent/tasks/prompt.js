import { taskCommand } from '../context/tasks.js';

const noteLines = (notes) => notes.map((n) => `- ${String(n.at).slice(0, 16).replace('T', ' ')}: ${n.text}`);

/** Opening prompt for a session started to carry on a logged task. */
export function composeTaskPrompt(task, { resumed, transcript, message = null }, command = taskCommand()) {
  const notes = task.notes || [];
  const lines = resumed
    ? [`This session was closed before the task "${task.text}" (task ${task.id}) was finished. Pick it back up where you left off.`]
    : [
      `Continue the task "${task.text}" (task ${task.id}), which an earlier session${task.sessionName ? ` ("${task.sessionName}")` : ''} started but did not finish.`,
      notes.length ? 'Progress recorded so far:' : 'No progress notes were recorded for it.',
      ...noteLines(notes),
      transcript && `The earlier session's full transcript is at ${transcript} (JSON lines) if you need more detail than the notes give.`,
    ];
  return [
    message && `${message}\n`,
    ...lines,
    `First run \`${command} pick ${task.id}\` to take the task over. Then check where things actually stand, tell me in a few lines, and carry on unless something needs my decision.`,
  ].filter(Boolean).join('\n');
}
