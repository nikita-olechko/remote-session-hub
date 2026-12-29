import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { TASK_STATUSES, isActive, isClosed } from '../../shared/task-status.js';

const MAX_DONE = 100;
const MAX_TEXT = 200;
const MAX_NOTE = 1000;
const MAX_NOTES = 40;

const clean = (value, max = 200) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '') || null;
const now = () => new Date().toISOString();

/**
 * Short tasks sessions log while they work, with the progress notes a later session needs to pick
 * them up, and the links between a task and the tasks it handed off.
 */
export function createTodoStore(file) {
  let items = [];
  try {
    items = JSON.parse(fs.readFileSync(file, 'utf8')).items || [];
  } catch {
    items = [];
  }

  function save() {
    const active = items.filter((t) => !isClosed(t));
    const closed = items.filter(isClosed).sort((a, b) => String(b.doneAt).localeCompare(String(a.doneAt))).slice(0, MAX_DONE);
    items = [...active, ...closed];
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const temp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(temp, JSON.stringify({ items }, null, 2));
    fs.renameSync(temp, file);
  }

  /** Appends a note, keeping the first one (the original ask) when older notes are dropped. */
  function appendNote(item, note) {
    const text = clean(note, MAX_NOTE);
    if (!text) return false;
    const notes = [...(item.notes || []), { at: now(), text }];
    item.notes = notes.length > MAX_NOTES ? [notes[0], ...notes.slice(-(MAX_NOTES - 1))] : notes;
    item.updatedAt = now();
    return true;
  }

  const find = (id) => (typeof id === 'string' && id.length >= 4 ? items.find((t) => t.id.startsWith(id)) || null : null);

  return {
    list: () => [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),

    add({ text, machineId, machineName, projectId, projectName, sessionId, sessionName, cwd, parentId, rootId, hops, ref }) {
      const body = clean(text, MAX_TEXT);
      if (!body) throw new Error('Write the task');
      const item = {
        id: crypto.randomUUID().slice(0, 8),
        text: body,
        status: 'open',
        machineId: clean(machineId, 80),
        machineName: clean(machineName),
        projectId: clean(projectId, 40),
        projectName: clean(projectName),
        sessionId: clean(sessionId, 100),
        sessionName: clean(sessionName),
        cwd: clean(cwd, 400),
        parentId: clean(parentId, 8),
        rootId: clean(rootId, 8),
        hops: Number.isInteger(hops) ? hops : 0,
        ref: clean(ref, 20),
        waitingOn: null,
        blockedOn: null,
        autoResumes: 0,
        notes: [],
        createdAt: now(),
        updatedAt: now(),
        doneAt: null,
      };
      items.push(item);
      save();
      return item;
    },

    get: find,

    /**
     * Sets a task's state. `waiting` takes what it waits on, `blocked` the id of the task it waits
     * for; a note given with it is kept as progress.
     */
    setStatus(id, status, note, { waitingOn = null, blockedOn = null } = {}) {
      const item = find(id);
      if (!item) return null;
      item.status = TASK_STATUSES.includes(status) ? status : 'open';
      item.doneAt = isClosed(item) ? now() : null;
      item.waitingOn = item.status === 'waiting' ? clean(waitingOn, 300) : null;
      item.blockedOn = item.status === 'blocked' ? clean(blockedOn, 8) : null;
      item.updatedAt = now();
      appendNote(item, note);
      save();
      return item;
    },

    addNote(id, note) {
      const item = find(id);
      if (!item) return null;
      if (!appendNote(item, note)) throw new Error('Write the note');
      save();
      return item;
    },

    /** Hands a task to another session, which then keeps it current. */
    assign(id, { sessionId, sessionName }) {
      const item = find(id);
      if (!item) return null;
      item.sessionId = clean(sessionId, 100);
      item.sessionName = clean(sessionName);
      item.updatedAt = now();
      save();
      return item;
    },

    /** Merges bookkeeping fields the hub keeps (machine, project, automatic resumes). */
    update(id, fields) {
      const item = find(id);
      if (!item) return null;
      for (const key of ['machineId', 'machineName', 'projectId', 'projectName', 'cwd']) {
        if (fields[key] !== undefined) item[key] = clean(fields[key], key === 'cwd' ? 400 : 80);
      }
      if (Number.isInteger(fields.autoResumes)) item.autoResumes = fields.autoResumes;
      item.updatedAt = now();
      save();
      return item;
    },

    /** Active tasks blocked on `id`. */
    waitersOf: (id) => items.filter((t) => isActive(t) && t.status === 'blocked' && t.blockedOn === id),

    /** Every task handed off under the root task `rootId`. */
    descendantsOf: (rootId) => items.filter((t) => t.rootId === rootId),

    remove(id) {
      const item = find(id);
      if (!item) return false;
      items = items.filter((t) => t !== item);
      save();
      return true;
    },
  };
}
