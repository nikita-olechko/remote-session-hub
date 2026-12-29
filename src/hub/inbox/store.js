import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const MAX_TEXT = 4000;
const MAX_CLOSED = 200;

const text = (value, max = 200) => (typeof value === 'string' ? value.slice(0, max) : null);

/**
 * Messages the hub holds for a session (or a project, when no session is named) until they can be
 * typed in, read by the session's hook at its next turn or start, or a session is started for them.
 */
export function createInboxStore(file) {
  let items = [];
  try {
    items = JSON.parse(fs.readFileSync(file, 'utf8')).items || [];
  } catch {
    items = [];
  }

  function save() {
    const pending = items.filter((m) => m.status === 'pending');
    const closed = items.filter((m) => m.status !== 'pending').slice(-MAX_CLOSED);
    items = [...pending, ...closed].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const temp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(temp, JSON.stringify({ items }, null, 2));
    fs.renameSync(temp, file);
  }

  const find = (id) => items.find((m) => m.id === id) || null;

  return {
    list: () => [...items],
    pending: () => items.filter((m) => m.status === 'pending'),
    get: find,

    /** Queues a message; `resumeTask` names a task to reopen when the session has ended. */
    add({ sessionId, sessionName, machineId, projectId, projectName, message, from, resumeTask, ref }) {
      const body = text(message, MAX_TEXT);
      if (!body?.trim()) throw new Error('Write a message');
      if (!sessionId && !(machineId && projectId)) throw new Error('A message needs a session or a machine and project');
      const item = {
        id: `m-${crypto.randomBytes(4).toString('hex')}`,
        status: 'pending',
        sessionId: text(sessionId, 100),
        sessionName: text(sessionName),
        machineId: text(machineId, 80),
        projectId: text(projectId, 40),
        projectName: text(projectName),
        message: body,
        from: text(from) || 'the hub',
        resumeTask: text(resumeTask, 8),
        ref: text(ref, 20),
        attempts: 0,
        lastError: null,
        createdAt: new Date().toISOString(),
        deliveredAt: null,
        via: null,
      };
      items.push(item);
      save();
      return item;
    },

    /** Pending messages for a session, marked delivered as they are handed over. */
    take(sessionId, via) {
      const taken = items.filter((m) => m.status === 'pending' && sessionId && m.sessionId === sessionId);
      for (const m of taken) Object.assign(m, { status: 'delivered', deliveredAt: new Date().toISOString(), via });
      if (taken.length) save();
      return taken;
    },

    delivered(id, via) {
      const m = find(id);
      if (!m) return null;
      Object.assign(m, { status: 'delivered', deliveredAt: new Date().toISOString(), via });
      save();
      return m;
    },

    /** Records a failed try; after `max` tries the message is given up on. */
    attempt(id, error, max) {
      const m = find(id);
      if (!m) return null;
      m.attempts += 1;
      m.lastError = text(error, 300);
      if (m.attempts >= max) m.status = 'failed';
      save();
      return m;
    },
  };
}
