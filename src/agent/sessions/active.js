import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { canTypeInto } from '../launch/console-input.js';
import { claudeProjectDir } from '../launch/running.js';

const SESSIONS_DIR = path.join(os.homedir(), '.claude', 'sessions');
const CLAUDE_CODE_URL = 'https://claude.ai/code';

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
}

function readSession(file) {
  try {
    return JSON.parse(fs.readFileSync(path.join(SESSIONS_DIR, file), 'utf8'));
  } catch {
    return null;
  }
}

const iso = (ms) => (Number.isFinite(ms) ? new Date(ms).toISOString() : null);

export function liveSessions() {
  const files = fs.existsSync(SESSIONS_DIR) ? fs.readdirSync(SESSIONS_DIR).filter((f) => /^\d+\.json$/.test(f)) : [];
  return files.map(readSession).filter((s) => s?.pid && isAlive(s.pid));
}

/** Sessions started in a terminal (on Windows) or a tmux pane can be typed into; ones a Remote Control server spawned have no console. */
const canMessage = (s) => s.entrypoint === 'cli' && canTypeInto(s.pid);

/** A running session by its id, with whether it can receive messages. */
export function findLiveSession(sessionId) {
  const session = liveSessions().find((s) => s.sessionId === sessionId);
  return session ? { pid: session.pid, name: session.name || null, waitingFor: session.waitingFor || null, canMessage: canMessage(session) } : null;
}

const sameDir = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
const lastActive = (s) => s.statusUpdatedAt || s.updatedAt || 0;

/** The most recently active running session in a folder. */
export function liveSessionIn(dir) {
  const session = liveSessions().filter((s) => s.cwd && sameDir(s.cwd, dir)).sort((a, b) => lastActive(b) - lastActive(a))[0];
  if (!session) return null;
  return {
    sessionId: session.sessionId || null,
    pid: session.pid,
    name: session.name || null,
    status: session.waitingFor || session.status || null,
    waitingFor: session.waitingFor || null,
    canMessage: canMessage(session),
  };
}

/**
 * The chat to carry over from a folder: its most recently active live session, else its newest
 * saved transcript. `pid` is set while that session is still running.
 */
export function latestSession(dir) {
  const live = liveSessions()
    .filter((s) => s.cwd && sameDir(s.cwd, dir) && s.sessionId)
    .sort((a, b) => lastActive(b) - lastActive(a));
  const transcripts = claudeProjectDir(dir);
  const saved = (id) => fs.existsSync(path.join(transcripts, `${id}.jsonl`));
  const current = live.find((s) => saved(s.sessionId));
  if (current) return { sessionId: current.sessionId, pid: current.pid };

  const files = fs.existsSync(transcripts) ? fs.readdirSync(transcripts).filter((f) => f.endsWith('.jsonl')) : [];
  const newest = files
    .map((f) => ({ f, stat: fs.statSync(path.join(transcripts, f)) }))
    .filter(({ stat }) => stat.size > 0)
    .sort((a, b) => b.stat.mtimeMs - a.stat.mtimeMs)[0];
  return newest ? { sessionId: path.basename(newest.f, '.jsonl'), pid: null } : null;
}

/** Claude Code sessions whose process is still running, newest activity first. */
export function listActiveSessions(catalog) {
  return liveSessions()
    .map((s) => {
      const project = s.cwd ? catalog.findByPath(s.cwd) : null;
      return {
        id: s.sessionId || String(s.pid),
        name: s.name || null,
        projectId: project?.id || null,
        projectName: project?.name || (s.cwd ? path.basename(s.cwd) : null),
        cwd: s.cwd || null,
        status: s.waitingFor || s.status || null,
        startedAt: iso(s.startedAt),
        updatedAt: iso(s.statusUpdatedAt || s.updatedAt),
        canMessage: canMessage(s),
        url: s.bridgeSessionId ? `${CLAUDE_CODE_URL}/${encodeURIComponent(s.bridgeSessionId)}` : null,
      };
    })
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
}
