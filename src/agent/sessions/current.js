import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * The Claude Code session this process runs inside, from the variables Claude Code sets for its
 * tools. Null outside a session.
 */
export function currentSession(env = process.env) {
  const sessionId = env.CLAUDE_CODE_SESSION_ID;
  if (!sessionId) return null;
  let file = {};
  try {
    file = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.claude', 'sessions', `${env.CLAUDE_PID}.json`), 'utf8'));
  } catch {
    file = {};
  }
  return { sessionId, name: file.name || null, cwd: file.cwd || process.cwd() };
}
