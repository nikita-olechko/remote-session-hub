import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { MAX_ATTACHMENTS, isAttachmentId } from '../../shared/attachments.js';

export const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];
export const EDITABLE = new Set(['scheduled', 'failed']);
const MAX_PROMPT_CHARS = 20_000;
const MAX_FINISHED = 50;
const MAX_LABEL_CHARS = 60;

/**
 * Validated task fields from user input; throws with a message the UI can show. A `session` task
 * starts a new session with the prompt; a `message` task types it into a running session.
 */
export function parseTaskInput(input) {
  const kind = input.kind === 'message' ? 'message' : 'session';
  const prompt = typeof input.prompt === 'string' ? input.prompt.trim() : '';
  if (!prompt) throw new Error(kind === 'message' ? 'Write a message' : 'Write a prompt');
  if (prompt.length > MAX_PROMPT_CHARS) throw new Error(`Prompts are limited to ${MAX_PROMPT_CHARS} characters`);
  const runAt = new Date(input.runAt);
  if (Number.isNaN(runAt.getTime())) throw new Error('Pick a valid time');
  const effort = input.effort || null;
  if (effort && !EFFORTS.includes(effort)) throw new Error(`Effort must be one of ${EFFORTS.join(', ')}`);
  const asap = input.asap === true;
  const attachments = input.attachments ?? [];
  if (!Array.isArray(attachments) || !attachments.every(isAttachmentId)) throw new Error('Invalid images');
  if (attachments.length > MAX_ATTACHMENTS) throw new Error(`Up to ${MAX_ATTACHMENTS} images can be attached`);
  if (kind === 'message') return { kind, prompt, runAt: runAt.toISOString(), asap, effort: null, closeExisting: false, carryContext: false, label: null, attachments };
  const closeExisting = input.closeExisting === true;
  const label = (typeof input.label === 'string' && input.label.trim().slice(0, MAX_LABEL_CHARS)) || null;
  return {
    kind, prompt, runAt: runAt.toISOString(), effort, asap, closeExisting, carryContext: closeExisting && input.carryContext === true, label, attachments,
  };
}

export function createScheduleStore(file) {
  let tasks = [];
  try {
    tasks = JSON.parse(fs.readFileSync(file, 'utf8')).tasks || [];
  } catch {
    tasks = [];
  }

  function save() {
    const finished = tasks.filter((t) => !EDITABLE.has(t.status) && t.status !== 'starting')
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const dropped = new Set(finished.slice(MAX_FINISHED).map((t) => t.id));
    tasks = tasks.filter((t) => !dropped.has(t.id));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const temp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(temp, JSON.stringify({ tasks }, null, 2));
    fs.renameSync(temp, file);
  }

  const now = () => new Date().toISOString();
  const find = (id) => tasks.find((t) => t.id === id) || null;

  // A start interrupted by a restart may or may not have opened a session, so it is not retried.
  for (const task of tasks.filter((t) => t.status === 'starting')) {
    Object.assign(task, { status: 'failed', result: { message: 'The connector restarted while starting this task; check active sessions before rescheduling', at: now() } });
  }

  return {
    list: () => [...tasks].sort((a, b) => a.runAt.localeCompare(b.runAt)),
    get: find,

    create(fields) {
      const task = { id: crypto.randomUUID(), ...fields, status: 'scheduled', result: null, createdAt: now(), updatedAt: now() };
      tasks.push(task);
      save();
      return task;
    },

    update(id, fields) {
      const task = find(id);
      if (!task) return null;
      Object.assign(task, fields, { updatedAt: now() });
      save();
      return task;
    },

    remove(id) {
      const before = tasks.length;
      tasks = tasks.filter((t) => t.id !== id);
      if (tasks.length !== before) save();
      return tasks.length !== before;
    },

    /** Scheduled tasks whose time has come; ASAP tasks are always due and wait on usage instead. */
    due: (at = Date.now()) => tasks.filter((t) => t.status === 'scheduled' && (t.asap || Date.parse(t.runAt) <= at)),
  };
}
