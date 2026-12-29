import fs from 'node:fs';
import { paths } from '../../shared/paths.js';
import { closeFlag } from '../../agent/support/role.js';

/** Ends the Claude session this command runs in (for support sessions that finished their work). */
export default async function closeSession() {
  const pid = Number(process.env.CLAUDE_PID);
  if (!pid) throw new Error('Not running inside a Claude Code session');
  fs.mkdirSync(paths.sessions, { recursive: true });
  fs.writeFileSync(closeFlag(pid), String(Date.now()));
  console.log('Closing this session.');
  setTimeout(() => process.kill(pid), 500);
}
