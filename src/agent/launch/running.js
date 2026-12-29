import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { paths } from '../../shared/paths.js';

// Claude Code allows one remote-control server per folder and records it in a bridge pointer.

const CLAUDE_CODE_URL = 'https://claude.ai/code';
const CTRL_C_SCRIPT = path.join(path.dirname(paths.runSession), 'windows', 'send-ctrl-c.ps1');
const pidFile = (projectId) => path.join(paths.running, `${projectId}.pid`);
/** Folder where Claude Code keeps a project's transcripts and bridge pointer. */
export const claudeProjectDir = (dir) => path.join(os.homedir(), '.claude', 'projects', path.resolve(dir).replace(/[^a-zA-Z0-9]/g, '-'));
const bridgePointer = (dir) => path.join(claudeProjectDir(dir), 'bridge-pointer.json');

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

/** Command line and start time of a live process, or null. */
function processInfo(pid) {
  if (process.platform === 'win32') {
    const out = execFileSync('powershell.exe', ['-NoProfile', '-Command',
      `$p = Get-CimInstance Win32_Process -Filter "ProcessId=${Number(pid)}"; if ($p) { $p.CommandLine; $p.CreationDate.ToUniversalTime().ToString('o') }`],
    { encoding: 'utf8' }).trim().split(/\r?\n/);
    return out[0] ? { commandLine: out[0], startedAt: out[1] || null } : null;
  }
  try {
    const commandLine = execFileSync('ps', ['-o', 'command=', '-p', String(pid)], { encoding: 'utf8' }).trim();
    return commandLine ? { commandLine, startedAt: null } : null;
  } catch {
    return null;
  }
}

/** A connector terminal's record: its pid and the spec it was launched with. Older records hold only the pid. */
function readRecord(projectId) {
  const record = readJson(pidFile(projectId));
  if (typeof record === 'number') return { pid: record, specFile: null };
  return record?.pid ? record : null;
}

export function recordRunning(projectId, pid, specFile) {
  fs.mkdirSync(paths.running, { recursive: true });
  fs.writeFileSync(pidFile(projectId), JSON.stringify({ pid, specFile }));
}

export function clearRunning(projectId, pid) {
  if (readRecord(projectId)?.pid === pid) fs.rmSync(pidFile(projectId), { force: true });
}

const isConnectorTerminal = (pid) => Boolean(processInfo(pid)?.commandLine.includes(path.basename(paths.runSession)));

/**
 * Sessions the connector launched whose terminal died without a clean exit (closed window, crash,
 * reboot). A clean exit clears its record, so these were not stopped on purpose.
 */
export function disconnectedRecords() {
  const files = fs.existsSync(paths.running) ? fs.readdirSync(paths.running).filter((f) => f.endsWith('.pid')) : [];
  return files
    .map((f) => ({ projectId: path.basename(f, '.pid'), ...readRecord(path.basename(f, '.pid')) }))
    .filter((r) => r.pid && !isConnectorTerminal(r.pid));
}

export const forgetRunning = (projectId) => fs.rmSync(pidFile(projectId), { force: true });

/**
 * A `claude remote-control` server for the folder. A pointer left by a server that died is
 * removed: remote-control would otherwise try to resume that ended session.
 */
function findServer(project) {
  const pointerFile = bridgePointer(project.path);
  const pointer = readJson(pointerFile);
  if (!pointer) return null;
  const info = pointer.pid ? processInfo(pointer.pid) : null;
  if (!info || !info.commandLine.includes('remote-control')) {
    fs.rmSync(pointerFile, { force: true });
    return null;
  }
  return {
    pid: pointer.pid,
    kind: 'Remote Control server',
    status: null,
    name: info.commandLine.match(/--name "([^"]+)"/)?.[1] || null,
    startedAt: info.startedAt,
    url: pointer.environmentId ? `${CLAUDE_CODE_URL}?environment=${encodeURIComponent(pointer.environmentId)}` : CLAUDE_CODE_URL,
  };
}

/** An interactive `claude` in the folder with Remote Control on, which also claims the folder. */
function findInteractive(project) {
  const dir = path.join(os.homedir(), '.claude', 'sessions');
  const cwd = path.resolve(project.path).toLowerCase();
  const entries = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /^\d+\.json$/.test(f)) : [];
  for (const file of entries) {
    const session = readJson(path.join(dir, file));
    if (!session?.bridgeSessionId || path.resolve(session.cwd || '').toLowerCase() !== cwd) continue;
    if (!processInfo(session.pid)) continue;
    return {
      pid: session.pid,
      kind: 'Terminal session with Remote Control',
      status: session.waitingFor || session.status || null,
      name: session.name || null,
      startedAt: session.startedAt ? new Date(session.startedAt).toISOString() : null,
      url: `${CLAUDE_CODE_URL}/${encodeURIComponent(session.bridgeSessionId)}`,
    };
  }
  return null;
}

/** Whatever currently holds the project's folder for Remote Control, if anything. */
export function findRunning(project) {
  return findServer(project) || findInteractive(project);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const GRACEFUL_STOP_MS = 8000;

/** Ctrl+C lets Claude deregister the folder; a forced kill leaves it claimed for several minutes. */
function interrupt(pid) {
  try {
    if (process.platform === 'win32') {
      execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', CTRL_C_SCRIPT, '-TargetPid', String(pid)], { stdio: 'ignore' });
    } else {
      process.kill(pid, 'SIGINT');
    }
  } catch {
    // Falls through to the forced kill
  }
}

function killTree(pid) {
  try {
    if (process.platform === 'win32') execFileSync('taskkill.exe', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' });
    else process.kill(pid, 'SIGKILL');
  } catch {
    // Already gone
  }
}

async function waitForExit(pid, ms) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(500)) {
    if (!processInfo(pid)) return true;
  }
  return false;
}

/** Ctrl+C, then a forced kill if it has not exited. Returns true when it shut down cleanly. */
export async function stopProcess(pid) {
  interrupt(pid);
  const clean = await waitForExit(pid, GRACEFUL_STOP_MS);
  if (!clean) killTree(pid);
  return clean;
}

/**
 * Stops what holds the folder: Ctrl+C first, then a forced kill of the connector terminal that
 * owns it (or the process itself). Returns true when it shut down cleanly.
 */
export async function stopRunning(project, running) {
  const owner = readRecord(project.id)?.pid;
  forgetRunning(project.id);
  const ownedByConnector = owner ? isConnectorTerminal(owner) : false;

  const clean = await stopProcess(running.pid);
  if (ownedByConnector) killTree(owner);
  fs.rmSync(bridgePointer(project.path), { force: true });
  return clean;
}
