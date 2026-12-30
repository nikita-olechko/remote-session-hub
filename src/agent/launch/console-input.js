import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { paths } from '../../shared/paths.js';
import { paneFor, pasteIntoPane } from './tmux/panes.js';

const TYPE_SCRIPT = path.join(path.dirname(paths.runSession), 'windows', 'type-message.ps1');

/** Whether the session `pid` can be typed into: any console on Windows, a tmux pane elsewhere. */
export const canTypeInto = (pid) => process.platform === 'win32' || (pid != null && paneFor(pid) !== null);

/** Types `text` into the console of `pid` as one pasted message and presses Enter. */
export async function typeIntoConsole(pid, text) {
  if (process.platform !== 'win32') {
    const pane = paneFor(pid);
    if (!pane) throw new Error('The session is not in a tmux pane, so it cannot be typed into');
    pasteIntoPane(pane, text);
    return;
  }
  fs.mkdirSync(paths.sessions, { recursive: true });
  const file = path.join(paths.sessions, `message-${crypto.randomBytes(6).toString('hex')}.txt`);
  fs.writeFileSync(file, text);
  try {
    await new Promise((resolve, reject) => {
      execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', TYPE_SCRIPT, '-TargetPid', String(pid), '-MessageFile', file],
        { windowsHide: true, timeout: 30_000 }, (error) => (error ? reject(new Error('Could not type into the session\'s terminal')) : resolve()));
    });
  } finally {
    fs.rmSync(file, { force: true });
  }
}
