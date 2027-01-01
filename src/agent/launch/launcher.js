import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { paths } from '../../shared/paths.js';
import { composeSessionContext } from '../context/compose.js';
import { sessionMachineTag, sessionName } from '../projects/identity.js';
import { supportSessionName } from '../support/role.js';
import { openTerminal } from './terminal.js';
import { findRunning, stopRunning } from './running.js';
import { ensureTrusted } from './trust.js';
import { ensureSidebarCategory } from './sidebar-category.js';

const SESSION_FILE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export function pruneSessionFiles() {
  if (!fs.existsSync(paths.sessions)) return;
  for (const name of fs.readdirSync(paths.sessions)) {
    const file = path.join(paths.sessions, name);
    if (Date.now() - fs.statSync(file).mtimeMs > SESSION_FILE_TTL_MS) fs.rmSync(file, { force: true });
  }
}

/** Writes the context and spec files for a launch and opens the terminal that runs it. */
async function openSession(project, machineName, name, spec) {
  const launchId = `${new Date().toISOString().replace(/[:.]/g, '-')}-${crypto.randomBytes(3).toString('hex')}`;
  fs.mkdirSync(paths.sessions, { recursive: true });

  const contextFile = path.join(paths.sessions, `${launchId}.md`);
  fs.writeFileSync(contextFile, composeSessionContext(project, { machineName, sessionName: name }));

  const specFile = path.join(paths.sessions, `${launchId}.json`);
  // Support sessions run from the shared support folder so the Claude apps group them apart; the project is added.
  const cwd = spec.mainSession ? paths.support : project.path;
  fs.mkdirSync(cwd, { recursive: true });
  fs.writeFileSync(specFile, JSON.stringify({ name, cwd, contextFile, ...spec, ...(spec.mainSession && { projectDir: project.path }) }, null, 2));

  try {
    ensureSidebarCategory(cwd, spec.mainSession ? 'support' : project.name);
  } catch (err) {
    console.error(`[agent] sidebar category for ${cwd}: ${err.message}`);
  }
  ensureTrusted(cwd);
  if (cwd !== project.path) ensureTrusted(project.path);
  return openTerminal({
    title: name,
    cwd,
    command: process.execPath,
    args: [paths.runSession, specFile],
  });
}

/** Starts an interactive Remote Control session; when one already holds the folder, only replaces it if asked to. */
export async function launchSession(project, config, { replace = false, label = '' } = {}) {
  const { machineName, permissionMode, chrome } = config;
  const running = findRunning(project);
  if (running && !replace) return { existing: running };
  const stoppedCleanly = running ? await stopRunning(project, running) : true;

  const name = sessionName(project.name, sessionMachineTag(config), label);
  const via = await openSession(project, machineName, name, { permissionMode, chrome, projectId: project.id });
  return { name, via, replaced: Boolean(running), stoppedCleanly };
}

/**
 * Starts an interactive Remote Control session that opens with `prompt`, optionally resuming a
 * saved chat. `scheduled` marks the name as started by a scheduled prompt; `model` sets `--model` when given.
 */
export async function launchPromptSession(project, config, { prompt, effort, model = null, resume = null, label = '', scheduled = true, mainSession = null }) {
  const { machineName, permissionMode, chrome } = config;
  const name = mainSession ? supportSessionName(mainSession, machineName)
    : sessionName(scheduled ? `${project.name} scheduled` : project.name, sessionMachineTag(config), label);
  const via = await openSession(project, machineName, name, { permissionMode, chrome, prompt, effort: effort || null, model, resume, scheduled, mainSession });
  return { name, via };
}

/**
 * Reopens the project's last conversation with Remote Control on, under the session's previous
 * name and options. Claude Code reattaches it to the existing claude.ai session.
 */
export async function continueSession(project, config, previous = {}) {
  const { machineName, permissionMode, chrome } = config;
  const name = previous.name || sessionName(project.name, sessionMachineTag(config));
  const via = await openSession(project, machineName, name, {
    permissionMode: previous.permissionMode ?? permissionMode,
    chrome: previous.chrome ?? chrome,
    projectId: project.id,
    continue: true,
  });
  return { name, via };
}
