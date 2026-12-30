#!/usr/bin/env node
// Runs inside the spawned terminal: starts an interactive Claude session with Remote Control on and
// the project context attached, opening with the scheduled prompt when there is one.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import readline from 'node:readline';
import { claudeExecutable, cleanEnv } from './claude-bin.js';
import { clearRunning, recordRunning } from './running.js';
import { MAIN_SESSION_ENV, PROJECT_DIR_ENV, closeFlag } from '../support/role.js';

const spec = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
let child = null;

process.title = spec.name;
process.on('SIGINT', () => {});
process.on('SIGTERM', () => {
  child?.kill();
  process.exit(0);
});

if (spec.projectId) {
  recordRunning(spec.projectId, process.pid, process.argv[2]);
  process.on('exit', () => clearRunning(spec.projectId, process.pid));
}

function waitForEnter(message) {
  if (spec.projectId) clearRunning(spec.projectId, process.pid);
  console.log(`\n${message} Press Enter to close.`);
  const rl = readline.createInterface({ input: process.stdin });
  rl.once('line', () => process.exit(1));
}

/** Spawned without a shell so the prompt is passed verbatim. */
function start() {
  const args = ['--remote-control', spec.name, spec.chrome ? '--chrome' : '--no-chrome'];
  // Support sessions keep their name, so the "support - " prefix keeps grouping them.
  if (spec.mainSession) args.push('--name', spec.name);
  if (spec.projectDir) args.push('--add-dir', spec.projectDir);
  if (spec.permissionMode) args.push('--permission-mode', spec.permissionMode);
  if (spec.model) args.push('--model', spec.model);
  if (spec.effort) args.push('--effort', spec.effort);
  if (spec.resume) args.push('--resume', spec.resume);
  else if (spec.continue) args.push('--continue');
  if (spec.prompt) args.push(spec.prompt);
  child = spawn(claudeExecutable(), args, {
    cwd: spec.cwd,
    env: cleanEnv({ SESSION_HUB_CONTEXT: spec.contextFile, SESSION_HUB_CHROME: spec.chrome ? '1' : '0', ...(spec.mainSession && { [MAIN_SESSION_ENV]: spec.mainSession }),
      ...(spec.projectDir && { [PROJECT_DIR_ENV]: spec.projectDir, CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD: '1' }) }),
    stdio: 'inherit',
  });
  child.on('error', (error) => waitForEnter(`Failed to start claude: ${error.message}.`));
  child.on('exit', (code) => {
    const flag = closeFlag(child.pid);
    if (fs.existsSync(flag)) {
      fs.rmSync(flag, { force: true });
      process.exit(0);
    }
    if (code) waitForEnter(`claude exited with code ${code}.`);
    else process.exit(0);
  });
}

console.log(`${spec.continue ? 'Reconnecting' : 'Starting'} ${spec.prompt && spec.scheduled !== false ? 'scheduled ' : ''}Claude session "${spec.name}" in ${spec.cwd}\n`);
try {
  start();
} catch (error) {
  waitForEnter(`Failed to start claude: ${error.message}.`);
}
