import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { paths } from '../../shared/paths.js';

/** Hooks this command can install: the event, the script, its matcher and timeout, and the flag that opts in. */
export const HOOKS = [
  { event: 'SessionStart', script: 'session-context.js', timeout: 10 },
  { event: 'UserPromptSubmit', script: 'inbox.js', timeout: 8, flag: 'inbox' },
  { event: 'PreToolUse', script: 'gate.js', timeout: 8, matcher: 'Bash', flag: 'gate' },
  { event: 'Stop', script: 'stop-nudge.js', timeout: 8, flag: 'stop-nudge' },
];

/** Adds or updates one hook in Claude Code settings, matched by its script name. */
export function upsertHook(settings, { event, script, timeout, matcher }) {
  const command = `node "${path.join(paths.hooks, script).replace(/\\/g, '/')}"`;
  settings.hooks ??= {};
  const groups = (settings.hooks[event] ??= []);
  const existing = groups.flatMap((g) => g.hooks || []).find((h) => h.command?.includes(script));
  if (existing) existing.command = command;
  else groups.push({ ...(matcher && { matcher }), hooks: [{ type: 'command', command, timeout }] });
  return existing ? 'updated' : 'installed';
}

export default function installHook({ flags = {} } = {}) {
  const settingsFile = path.join(os.homedir(), '.claude', 'settings.json');
  const settings = fs.existsSync(settingsFile) ? JSON.parse(fs.readFileSync(settingsFile, 'utf8')) : {};
  const chosen = HOOKS.filter((h) => !h.flag || flags[h.flag] === true);
  const results = chosen.map((h) => `${h.event} (${h.script}) ${upsertHook(settings, h)}`);

  if (fs.existsSync(settingsFile)) fs.copyFileSync(settingsFile, settingsFile + '.bak');
  fs.mkdirSync(path.dirname(settingsFile), { recursive: true });
  fs.writeFileSync(settingsFile, JSON.stringify(settings, null, 2) + '\n');
  console.log(`${results.join('\n')}\nin ${settingsFile}`);
}
