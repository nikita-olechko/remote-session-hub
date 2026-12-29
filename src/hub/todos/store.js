import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const MAX_DONE = 100;
const MAX_TEXT = 200;
const MAX_NOTE = 1000;
const MAX_NOTES = 20;

const clean = (value, max = 200) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '') || null;

/** Short tasks sessions log while they work, with the progress notes a later session needs to pick them up. */
export function createTodoStore(file) {
  let items = [];
  try {
    items = JSON.parse(fs.readFileSync(file, 'utf8')).items || [];
  } catch {
    items = [];
  }

  function save() {
    const open = items.filter((t) => t.status === 'open');
    const done = items.filter((t) => t.status === 'done').sort((a, b) => b.doneAt.localeCompare(a.doneAt)).slice(0, MAX_DONE);
    items = [...open, ...done];
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const temp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(temp, JSON.stringify({ items }, null, 2));
    fs.renameSync(temp, file);
  }

  function appendNote(item, note) {
    const text = clean(note, MAX_NOTE);
    if (!text) return false;
    item.notes = [...(item.notes || []), { at: new Date().toISOString(), text }].slice(-MAX_NOTES);
    return true;
  }

  const find = (id) => (typeof id === 'string' && id.length >= 4 ? items.find((t) => t.id.startsWith(id)) || null : null);

  return {
    list: () => [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),

    add({ text, machineId, machineName, projectId, projectName, sessionId, sessionName, cwd }) {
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
        notes: [],
        createdAt: new Date().toISOString(),
        doneAt: null,
      };
      items.push(item);
      save();
      return item;
    },

    get: find,

    /** Marks a task done or open; a note given with it is kept as progress. */
    setStatus(id, status, note) {
      const item = find(id);
      if (!item) return null;
      item.status = status === 'done' ? 'done' : 'open';
      item.doneAt = item.status === 'done' ? new Date().toISOString() : null;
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
      save();
      return item;
    },

    remove(id) {
      const item = find(id);
      if (!item) return false;
      items = items.filter((t) => t !== item);
      save();
      return true;
    },
  };
}
