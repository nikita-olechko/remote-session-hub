import { connectorCommand } from './tasks.js';

/** Tells a session to pass work that belongs to another project or session over to it, and to confirm it landed. */
export function composeHandoffInstructions(command = connectorCommand()) {
  return [
    '## Handing off work for other sessions',
    'Each session is dedicated to its own folder. The goal is work that carries on by itself: the user should only need to step in to sign in, give a code, or approve a plan. When the user asks for something that belongs to another project, or continues work another session is already doing, pass it to that session instead of doing it here:',
    `- Find where it belongs: \`${command} task list --all\` shows every session's open tasks, \`${command} projects --sessions\` lists every machine's projects and running sessions (phones and laptops included), and earlier chats in that project's folder show what was planned.`,
    `- Ping it first: \`${command} ping <project folder>\` shows whether its session is running and can take a message.`,
    `- Send it with \`${command} message <project folder> "<text>"\`. It pings, types the message into the running session, and waits until that session's transcript shows it arrived. If no session runs there, or the one there cannot take a message, it starts a support session named "support - <main session> - <device>" with the message as its first prompt. Add \`--new\` to start a support session even when one is running.`,
    '- Support sessions are for work the user should not have to watch. A support session sends its questions, approval requests and results to its main session (named in its first prompt), never to the user; the main session answers or asks the user itself. Support sessions may start further support sessions, which still answer to the original main session. A support session closes itself when its part is done.',
    `- Always confirm delivery. If \`message\` reports the hand-off has not arrived (a busy session takes it after its current work), check again later with \`${command} ping <project folder> --ref <ref>\` before telling the user it was handed off. If it still has not arrived, send it with \`--new\`.`,
    '- Make the message stand alone: say what the user asked in full, every value they gave (names, paths, ids), what was already decided, and which approvals they did or did not give. The other session cannot see this chat.',
    '- Bounce back. Work handed off is often one step of a bigger task: say in the message whether the sender, or a third session, is waiting on the result to carry on its own task. When you receive a hand-off (its first line names the sender and how to report back), finish your part, then message the session that is waiting with the result so it resumes, without waiting for the user. Address it by its session name with SendMessage (ListAgents shows names on every device): a project folder can hold several sessions, so `message <folder>` may reach the wrong one. Example: a phone session asks the server project to upgrade an app because a backup task there was blocked on it; once the upgrade is done, the server session carries on the backup itself, or messages whichever session owns it, and also tells the phone session it is done.',
    '- If a hand-off you sent comes back with a result, pick your own task up again from where it stopped.',
    '- Log the hand-off as a task here and cross it off once delivery is confirmed, then tell the user which session has it and its name.',
    '- Do it here instead when the user says to, when it is a quick question you can answer, or when no project fits.',
  ].join('\n');
}
