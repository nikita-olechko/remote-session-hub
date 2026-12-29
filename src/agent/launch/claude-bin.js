import fs from 'node:fs';
import path from 'node:path';

const SHIM_TARGET = /"%dp0%\\([^"]+\.exe)"/i;

/** The real `claude` executable, so it can run without a shell (npm's .cmd shims need one). */
export function claudeExecutable() {
  if (process.platform !== 'win32') return 'claude';
  for (const dir of (process.env.PATH || '').split(path.delimiter).filter(Boolean)) {
    const exe = path.join(dir, 'claude.exe');
    if (fs.existsSync(exe)) return exe;
    const shim = path.join(dir, 'claude.cmd');
    if (!fs.existsSync(shim)) continue;
    const target = fs.readFileSync(shim, 'utf8').match(SHIM_TARGET)?.[1];
    if (target && fs.existsSync(path.join(dir, target))) return path.join(dir, target);
  }
  throw new Error('claude executable not found on PATH');
}

/** Environment without markers inherited from a parent Claude Code session. */
export function cleanEnv(extra = {}) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^CLAUDE(_CODE_|CODE$|_PID$)/.test(key)));
  return { ...env, ...extra };
}
