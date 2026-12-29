import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { paths } from '../../shared/paths.js';

const MARKER = 'session-context.js';

export default function installHook() {
  const settingsFile = path.join(os.homedir(), '.claude', 'settings.json');
  const settings = fs.existsSync(settingsFile) ? JSON.parse(fs.readFileSync(settingsFile, 'utf8')) : {};
  const command = `node "${paths.sessionHook.replace(/\\/g, '/')}"`;

  settings.hooks ??= {};
  const groups = (settings.hooks.SessionStart ??= []);
  const existing = groups.flatMap((g) => g.hooks || []).find((h) => h.command?.includes(MARKER));
  if (existing) {
    existing.command = command;
  } else {
    groups.push({ hooks: [{ type: 'command', command, timeout: 10 }] });
  }

  if (fs.existsSync(settingsFile)) fs.copyFileSync(settingsFile, settingsFile + '.bak');
  fs.mkdirSync(path.dirname(settingsFile), { recursive: true });
  fs.writeFileSync(settingsFile, JSON.stringify(settings, null, 2) + '\n');
  console.log(`SessionStart hook ${existing ? 'updated' : 'installed'} in ${settingsFile}`);
}
