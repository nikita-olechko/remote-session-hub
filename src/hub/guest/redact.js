import { MASK, firstWord, maskNames } from './mask.js';

const PATH = /(?:\b[A-Za-z]:[\\/]|~[\\/]|\\\\|\/(?:Users|home|mnt|var|etc|opt|srv|tmp)\/)[^\s,;)'"]*/g;
const IP = /\b\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?\b/g;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const HIDDEN_PROMPT = 'Prompt hidden in the demo';

const pick = (source, keys) => Object.fromEntries(keys.map((k) => [k, source[k] ?? null]));

/** Text with file paths, IP addresses and email addresses replaced by placeholders. */
export const scrub = (value) => (typeof value === 'string'
  ? value.replace(PATH, '[path]').replace(IP, '[address]').replace(EMAIL, '[email]')
  : value);

const project = (p) => ({
  ...pick(p, ['id', 'category', 'group', 'curated']),
  name: firstWord(p.name, p.group),
  relativePath: firstWord(p.name, p.group),
  summary: p.summary ? MASK : '',
});

const session = (s, projects) => ({
  ...pick(s, ['id', 'projectId', 'status', 'startedAt', 'updatedAt']),
  ...maskNames(s, projects),
  cwd: null,
  url: null,
  canMessage: false,
});

const allProjects = (machines) => machines.flatMap((m) => m.projects || []);

/** Machines with their projects and sessions, names cut to a word, minus folders, paths and links. */
export const guestMachines = (machines) => machines.map((m) => ({
  ...pick(m, ['id', 'name', 'online', 'lastSeen']),
  roots: [],
  projects: (m.projects || []).map(project),
  sessions: (m.sessions || []).map((s) => session(s, m.projects || [])),
}));

/** Scheduled prompts without their text, attachments or results. */
export const guestTasks = (tasks, machines) => tasks.map((t) => {
  const names = maskNames({ projectName: t.projectName, name: [t.sessionName, t.label].filter(Boolean).join(' ') }, allProjects(machines));
  const short = (text) => (text && names.name !== MASK ? firstWord(scrub(text)) : text && MASK);
  return {
    ...pick(t, ['id', 'kind', 'machineId', 'machineName', 'projectId', 'runAt', 'effort',
      'asap', 'closeExisting', 'carryContext', 'status', 'createdAt', 'updatedAt']),
    projectName: names.projectName,
    sessionName: short(t.sessionName) ?? null,
    label: short(t.label) ?? null,
    prompt: HIDDEN_PROMPT,
    attachments: [],
    result: null,
    note: null,
  };
});

/** Prompt history without the prompts, their attachments or messages, which quote session names. */
export const guestHistory = (entries, machines) => entries.map((e) => {
  const names = maskNames({ projectName: e.projectName, name: e.sessionName }, allProjects(machines));
  return {
    ...pick(e, ['id', 'machineId', 'machineName', 'projectId', 'effort', 'ok', 'createdAt']),
    projectName: names.projectName,
    sessionName: names.name,
    prompt: HIDDEN_PROMPT,
    attachments: [],
    message: e.ok === false ? 'Failed to start' : null,
  };
});
