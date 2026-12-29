import crypto from 'node:crypto';
import { sanitizeScripts } from './scripts.js';

const POLL_HOLD_MS = 25_000;
const ONLINE_GRACE_MS = 45_000;
const COMMAND_TIMEOUT_MS = 45_000;
const CLAUDE_URL = /^https:\/\/claude\.ai\/code(\?[\w=&%.-]*)?$/;
const SESSION_URL = /^https:\/\/claude\.ai\/code\/[\w%-]+$/;
const MAX_SESSIONS = 50;

const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : null);

/** Keeps only the fields the UI shows about an already-running session. */
function sanitizeExisting(existing) {
  if (!existing || typeof existing !== 'object') return undefined;
  return {
    kind: text(existing.kind, 80),
    status: text(existing.status, 80),
    name: text(existing.name, 200),
    startedAt: typeof existing.startedAt === 'string' ? existing.startedAt.slice(0, 40) : null,
    url: CLAUDE_URL.test(existing.url) ? existing.url : 'https://claude.ai/code',
  };
}

/** Keeps only the fields the UI shows about an active session. */
function sanitizeSessions(sessions) {
  if (!Array.isArray(sessions)) return [];
  return sessions.slice(0, MAX_SESSIONS).filter((s) => s && typeof s === 'object').map((s) => ({
    id: text(s.id, 80),
    name: text(s.name, 200),
    projectId: text(s.projectId, 40),
    projectName: text(s.projectName, 200),
    cwd: text(s.cwd, 400),
    status: text(s.status, 80),
    startedAt: text(s.startedAt, 40),
    updatedAt: text(s.updatedAt, 40),
    canMessage: s.canMessage === true,
    url: SESSION_URL.test(s.url) ? s.url : null,
  }));
}

/** Keeps only the fields the UI shows about a project root. */
function sanitizeRoots(roots) {
  if (!Array.isArray(roots)) return [];
  return roots.slice(0, 20).filter((r) => r && typeof r.id === 'string').map((r) => ({
    id: text(r.id, 40), label: text(r.label, 80), path: text(r.path, 400),
  }));
}

/** Keeps only the fields the UI shows about a folder listing. */
function sanitizeFolders(folders) {
  if (!Array.isArray(folders)) return undefined;
  return folders.slice(0, 500).filter((f) => f && typeof f.name === 'string').map((f) => ({ name: text(f.name, 200), repo: f.repo === true }));
}

function sanitizeConversation({ running, status, sessionId, messages }) {
  return {
    running: running === true,
    status: text(status, 200),
    sessionId: text(sessionId, 100),
    messages: messages.slice(-100).filter((m) => m && typeof m.text === 'string').map((m) => ({
      id: text(m.id, 100), role: m.role === 'user' ? 'user' : 'assistant', text: text(m.text, 5000), at: text(m.at, 40),
    })),
  };
}

/** What a machine can do: connector version, OS, whether sessions can be typed into, its tools. */
function sanitizeInfo(info) {
  if (!info || typeof info !== 'object') return null;
  const list = (v) => (Array.isArray(v) ? v.slice(0, 50).filter((x) => typeof x === 'string').map((x) => x.slice(0, 80)) : []);
  return {
    version: text(info.version, 40),
    platform: text(info.platform, 20),
    canType: info.canType === true,
    chrome: info.chrome === true,
    mcp: list(info.mcp),
    apps: list(info.apps),
  };
}

/** A relay-check answer: whether the project's session runs and which session got a hand-off. */
function sanitizeCheck({ running, session, receipt }) {
  return {
    running: running === true,
    session: session ? { name: text(session.name, 200), status: text(session.status, 200), waitingFor: text(session.waitingFor, 200), canMessage: session.canMessage === true } : null,
    ...(receipt !== undefined && {
      receipt: receipt ? { sessionId: text(receipt.sessionId, 100), receivedAt: text(String(receipt.receivedAt), 40), replied: receipt.replied === true } : null,
    }),
  };
}

export function createRegistry() {
  const machines = new Map();
  const pendingResults = new Map();

  function machine(id) {
    if (!machines.has(id)) {
      machines.set(id, { id, name: id, projects: [], roots: [], sessions: [], scripts: null, info: null, lastSeen: 0, queue: [], waiter: null });
    }
    return machines.get(id);
  }

  function release(entry, commands) {
    if (!entry.waiter) return;
    const { resolve, timer } = entry.waiter;
    clearTimeout(timer);
    entry.waiter = null;
    resolve(commands);
  }

  const flush = (entry) => entry.waiter && release(entry, entry.queue.splice(0));

  return {
    list() {
      return [...machines.values()].map((m) => ({
        id: m.id,
        name: m.name,
        nameTag: m.nameTag ?? m.name,
        online: Boolean(m.waiter) || Date.now() - m.lastSeen < ONLINE_GRACE_MS,
        lastSeen: m.lastSeen,
        projects: m.projects,
        roots: m.roots,
        sessions: m.sessions,
        info: m.info,
      }));
    },

    /** Each machine's last scripts report, for the Scripts page. */
    scripts() {
      return [...machines.values()].map((m) => ({
        machineId: m.id,
        machineName: m.name,
        online: Boolean(m.waiter) || Date.now() - m.lastSeen < ONLINE_GRACE_MS,
        ...(m.scripts || { collectedAt: null, error: null, items: [] }),
      }));
    },

    poll({ id, name, nameTag, projects, roots, sessions, scripts, info }) {
      const entry = machine(id);
      entry.name = name || id;
      entry.nameTag = typeof nameTag === 'string' ? nameTag.slice(0, 80) : entry.name;
      if (Array.isArray(projects)) entry.projects = projects;
      if (roots !== undefined) entry.roots = sanitizeRoots(roots);
      if (sessions !== undefined) entry.sessions = sanitizeSessions(sessions);
      if (scripts !== undefined) entry.scripts = sanitizeScripts(scripts);
      if (info !== undefined) entry.info = sanitizeInfo(info);
      entry.lastSeen = Date.now();
      release(entry, []);
      if (entry.queue.length) return Promise.resolve(entry.queue.splice(0));
      return new Promise((resolve) => {
        const timer = setTimeout(() => {
          entry.waiter = null;
          entry.lastSeen = Date.now();
          resolve([]);
        }, POLL_HOLD_MS);
        entry.waiter = { resolve, timer };
      });
    },

    dispatch(machineId, command) {
      const entry = machines.get(machineId);
      if (!entry) return Promise.reject(new Error('Unknown machine'));
      const id = crypto.randomUUID();
      return new Promise((resolve) => {
        const timer = setTimeout(() => {
          pendingResults.delete(id);
          entry.queue = entry.queue.filter((c) => c.id !== id);
          resolve({ ok: false, message: 'The machine did not respond in time' });
        }, COMMAND_TIMEOUT_MS);
        pendingResults.set(id, { resolve, timer });
        entry.queue.push({ id, ...command });
        flush(entry);
      });
    },

    requeue(machineId, commands) {
      const entry = machines.get(machineId);
      if (!entry || !commands.length) return;
      entry.queue.unshift(...commands);
      flush(entry);
    },

    complete(result) {
      const pending = pendingResults.get(result.id);
      if (!pending) return false;
      clearTimeout(pending.timer);
      pendingResults.delete(result.id);
      pending.resolve({
        ok: Boolean(result.ok),
        message: String(result.message || ''),
        sessionName: result.sessionName,
        retry: result.retry === true,
        existing: sanitizeExisting(result.existing),
        ...(result.folders && { folders: sanitizeFolders(result.folders), isRepo: result.isRepo === true }),
        ...(Array.isArray(result.messages) && sanitizeConversation(result)),
        ...(typeof result.started === 'boolean' && { started: result.started }),
        ...(result.check === true && sanitizeCheck(result)),
      });
      return true;
    },
  };
}
