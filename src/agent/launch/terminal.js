import { spawn } from 'node:child_process';

const WT_WINDOW = 'remote-session-hub';

function spawnDetached(file, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, { detached: true, stdio: 'ignore', windowsHide: false, ...options });
    child.once('error', reject);
    child.once('spawn', () => {
      child.unref();
      resolve();
    });
  });
}

const quote = (s) => `"${String(s).replace(/"/g, '')}"`;
const shQuote = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;

async function openWindows({ title, cwd, command, args }) {
  try {
    await spawnDetached('wt.exe', [
      '-w', WT_WINDOW, 'new-tab', '--title', title, '--suppressApplicationTitle', '-d', cwd, command, ...args,
    ]);
    return 'Windows Terminal';
  } catch {
    const line = ['/c', 'start', quote(title), '/D', quote(cwd), quote(command), ...args.map(quote)].join(' ');
    await spawnDetached('cmd.exe', [line], { windowsVerbatimArguments: true });
    return 'console window';
  }
}

async function openMac({ cwd, command, args }) {
  const script = ['cd', shQuote(cwd), '&&', shQuote(command), ...args.map(shQuote)].join(' ');
  const escaped = script.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  await spawnDetached('osascript', ['-e', `tell application "Terminal" to do script "${escaped}"`, '-e', 'tell application "Terminal" to activate']);
  return 'Terminal';
}

async function openLinux({ cwd, command, args }) {
  await spawnDetached('x-terminal-emulator', ['-e', command, ...args], { cwd });
  return 'terminal';
}

export function openTerminal(spec) {
  if (process.platform === 'win32') return openWindows(spec);
  if (process.platform === 'darwin') return openMac(spec);
  return openLinux(spec);
}
