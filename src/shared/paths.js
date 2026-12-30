import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export const dataDir = process.env.SESSION_HUB_HOME || path.join(os.homedir(), '.remote-session-hub');

export const paths = {
  config: path.join(dataDir, 'config.json'),
  lock: path.join(dataDir, 'connector.pid'),
  logs: path.join(dataDir, 'logs'),
  sessions: path.join(dataDir, 'sessions'),
  support: path.join(dataDir, 'support'),
  attachments: path.join(dataDir, 'attachments'),
  schedules: path.join(dataDir, 'schedules.json'),
  history: path.join(dataDir, 'history.json'),
  todos: path.join(dataDir, 'todos.json'),
  approvals: path.join(dataDir, 'approvals.json'),
  inbox: path.join(dataDir, 'inbox.json'),
  audit: path.join(dataDir, 'audit.jsonl'),
  autonomy: path.join(dataDir, 'autonomy.json'),
  running: path.join(dataDir, 'running'),
  bin: path.join(dataDir, 'bin'),
  tunnelConfig: path.join(dataDir, 'tunnel.yml'),
  web: path.join(repoRoot, 'web'),
  contexts: process.env.SESSION_HUB_CONTEXTS || path.join(dataDir, 'contexts'),
  runSession: path.join(repoRoot, 'src', 'agent', 'launch', 'run-session.js'),
  sessionHook: path.join(repoRoot, 'src', 'agent', 'hook', 'session-context.js'),
  hooks: path.join(repoRoot, 'src', 'agent', 'hook'),
};
