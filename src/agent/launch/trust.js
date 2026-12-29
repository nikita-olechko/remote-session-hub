import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CLAUDE_STATE = path.join(os.homedir(), '.claude.json');

const projectKey = (dir) => path.resolve(dir).split(path.sep).join('/');

/** Marks a folder as trusted in Claude Code's state so remote-control skips the trust prompt. */
export function ensureTrusted(dir) {
  if (!fs.existsSync(CLAUDE_STATE)) return false;
  const state = JSON.parse(fs.readFileSync(CLAUDE_STATE, 'utf8'));
  const key = projectKey(dir);
  state.projects ??= {};
  if (state.projects[key]?.hasTrustDialogAccepted) return false;

  state.projects[key] = { ...state.projects[key], hasTrustDialogAccepted: true };
  const temp = `${CLAUDE_STATE}.${process.pid}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(state, null, 2));
  fs.renameSync(temp, CLAUDE_STATE);
  return true;
}
