import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const APPROVAL_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_CLOSED = 200;
const ID = /^a-[0-9a-f]{6}$/;

const text = (value, max = 200) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '') || null;

/**
 * Approvals the user grants on the Tasks page. Each covers one action, exactly as worded, and is
 * used once within a day of being granted. Sessions can request and check them, never grant them.
 */
export function createApprovalStore(file, ttlMs = APPROVAL_TTL_MS) {
  let items = [];
  try {
    items = JSON.parse(fs.readFileSync(file, 'utf8')).items || [];
  } catch {
    items = [];
  }

  function save() {
    const open = items.filter((a) => a.status === 'pending' || a.status === 'granted');
    const closed = items.filter((a) => a.status !== 'pending' && a.status !== 'granted').slice(-MAX_CLOSED);
    items = [...open, ...closed].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const temp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(temp, JSON.stringify({ items }, null, 2));
    fs.renameSync(temp, file);
  }

  /** Marks a granted approval expired once its day has passed. */
  function refresh(item, now = Date.now()) {
    if (item?.status === 'granted' && Date.parse(item.expiresAt) <= now) {
      item.status = 'expired';
      save();
    }
    return item;
  }

  const find = (id) => refresh(ID.test(id || '') ? items.find((a) => a.id === id) || null : null);

  return {
    list: () => items.map((a) => refresh(a)).slice().reverse(),
    get: find,

    request({ action, project, machineId, machineName, sessionId, sessionName, taskId, doer }) {
      const body = text(action, 1000);
      if (!body) throw new Error('Say exactly what the approval is for');
      const item = {
        id: `a-${crypto.randomBytes(3).toString('hex')}`,
        status: 'pending',
        action: body,
        project: text(project),
        machineId: text(machineId, 80),
        machineName: text(machineName),
        sessionId: text(sessionId, 100),
        sessionName: text(sessionName),
        taskId: text(taskId, 8),
        doer: text(doer),
        createdAt: new Date().toISOString(),
        decidedAt: null,
        expiresAt: null,
        usedAt: null,
        usedBy: null,
      };
      items.push(item);
      save();
      return item;
    },

    /** The user's decision; an edited action narrows what the approval covers. */
    decide(id, { approve, action }) {
      const item = find(id);
      if (!item || item.status !== 'pending') return null;
      const now = Date.now();
      item.status = approve ? 'granted' : 'rejected';
      item.decidedAt = new Date(now).toISOString();
      if (approve) {
        item.action = text(action, 1000) || item.action;
        item.expiresAt = new Date(now + ttlMs).toISOString();
      }
      save();
      return item;
    },

    /**
     * Uses a granted approval once; null when it is not (or no longer) granted, or when another
     * machine or session asks: an approval belongs to the session that requested it.
     */
    use(id, { sessionName, machineId, sessionId } = {}) {
      const item = find(id);
      if (item?.status !== 'granted') return null;
      if (item.machineId && item.machineId !== machineId) return null;
      if (item.sessionId && sessionId && item.sessionId !== sessionId) return null;
      Object.assign(item, { status: 'used', usedAt: new Date().toISOString(), usedBy: text(sessionName) });
      save();
      return item;
    },
  };
}
