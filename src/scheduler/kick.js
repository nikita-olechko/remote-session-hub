import { spawn } from 'node:child_process';
import { claudeExecutable, cleanEnv } from '../agent/launch/claude-bin.js';

const KICK_TIMEOUT_MS = 3 * 60 * 1000;

/** Runs one headless `claude -p` prompt in `cwd` and resolves with its reply once it exits. Spawned without a shell, so the prompt is passed verbatim. */
export function startUsageWindow({ cwd, prompt, model }) {
  const { SESSION_HUB_CONTEXT, ...env } = cleanEnv();
  const args = ['-p', String(prompt), ...(model ? ['--model', String(model)] : [])];
  return new Promise((resolve, reject) => {
    const child = spawn(claudeExecutable(), args, { cwd, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    child.stdout.on('data', (chunk) => { output += chunk; });
    child.stderr.on('data', (chunk) => { output += chunk; });
    const timer = setTimeout(() => child.kill(), KICK_TIMEOUT_MS);
    child.on('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on('exit', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(output.trim());
      else reject(new Error(`claude exited with ${code ?? 'timeout'}: ${output.trim().slice(0, 200)}`));
    });
  });
}
