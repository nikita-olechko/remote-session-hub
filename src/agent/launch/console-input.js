import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { paths } from '../../shared/paths.js';

const TYPE_SCRIPT = path.join(path.dirname(paths.runSession), 'windows', 'type-message.ps1');

export const canTypeInto = () => process.platform === 'win32';

/** Types `text` into the console of `pid` as one pasted message and presses Enter. */
export async function typeIntoConsole(pid, text) {
  if (!canTypeInto()) throw new Error('Typing into a running session is only supported on Windows');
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
