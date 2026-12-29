import fs from 'node:fs';
import path from 'node:path';
import { createLogger } from '../../shared/log.js';
import { launchPromptSession } from '../launch/launcher.js';
import { claudeProjectDir } from '../launch/running.js';
import { normalizeRoot } from '../projects/roots.js';
import { composeTaskPrompt } from '../tasks/prompt.js';

const log = createLogger('agent');

const inside = (parent, dir) => {
  const relative = path.relative(parent, dir);
  return !relative.startsWith('..') && !path.isAbsolute(relative);
};

/** The task's project by id, else its folder when that still exists under a configured root. */
function taskProject(task, { catalog, config }) {
  catalog.refresh();
  const known = (task.projectId && catalog.get(task.projectId)) || (task.cwd && catalog.findByPath(task.cwd));
  if (known) return known;
  if (!task.cwd || !fs.existsSync(task.cwd)) return null;
  const dir = path.resolve(task.cwd);
  const root = config.roots.map(normalizeRoot).find((r) => inside(r.path, dir));
  if (!root) return null;
  return catalog.describeFolder(root.path === dir ? root : { ...root, name: null }, dir);
}

function savedTranscript(dir, sessionId) {
  if (!sessionId) return null;
  const file = path.join(claudeProjectDir(dir), `${sessionId}.jsonl`);
  return fs.existsSync(file) && fs.statSync(file).size > 0 ? file : null;
}

/** Starts a session for a logged task, reopening its chat when asked and still saved, else fresh with its notes. */
export async function resumeTask(command, { catalog, config }) {
  const { task, mode } = command;
  const project = taskProject(task, { catalog, config });
  if (!project) return { ok: false, message: `The task's folder ${task.cwd || ''} is no longer available on ${config.machineName}` };

  const transcript = savedTranscript(project.path, task.sessionId);
  const resumed = mode === 'resume' && Boolean(transcript);
  const prompt = composeTaskPrompt(task, { resumed, transcript, message: typeof command.message === 'string' ? command.message : null });
  const { name, via } = await launchPromptSession(project, config, {
    prompt,
    resume: resumed ? task.sessionId : null,
    label: resumed ? '' : 'task',
    scheduled: false,
  });
  log.info(`task ${task.id}: started "${name}" in ${project.path} via ${via}${resumed ? ` resuming ${task.sessionId}` : ''}`);
  const fellBack = mode === 'resume' && !resumed ? ' (the old chat was not saved, so it starts fresh with the task notes)' : '';
  return { ok: true, sessionName: name, message: `Started "${name}" in a new ${via}${resumed ? ', reopening the earlier chat' : ''}${fellBack}` };
}
