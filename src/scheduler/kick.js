import { spawn } from 'node:child_process';

const KICK_TIMEOUT_MS = 3 * 60 * 1000;

const quoteArg = (s) => `"${String(s).replace(/"/g, '\\"')}"`;

/** Runs one headless `claude -p` prompt in `cwd` and resolves with its reply once it exits. */
export function startUsageWindow({ cwd, prompt, model }) {
  const { SESSION_HUB_CONTEXT, ...env } = process.env;
  const modelArg = model ? ` --model ${quoteArg(model)}` : '';
  return new Promise((resolve, reject) => {
    const child = spawn(`claude -p ${quoteArg(prompt)}${modelArg}`, {
      cwd, env, shell: true, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    });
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
