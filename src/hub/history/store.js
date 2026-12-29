import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const MAX_ENTRIES = 200;

export function createHistoryStore(file) {
  let entries = [];
  try {
    entries = JSON.parse(fs.readFileSync(file, 'utf8')).entries || [];
  } catch {
    entries = [];
  }

  function save() {
    entries = entries.slice(0, MAX_ENTRIES);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const temp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(temp, JSON.stringify({ entries }, null, 2));
    fs.renameSync(temp, file);
  }

  return {
    list: () => [...entries],

    record({ prompt, projectId, projectName, machineId, machineName, effort, attachments = [], sessionName, ok = true, message = null }) {
      const entry = {
        id: crypto.randomUUID(),
        prompt,
        projectId,
        projectName,
        machineId,
        machineName,
        effort: effort || null,
        attachments,
        sessionName: sessionName || null,
        ok,
        message,
        createdAt: new Date().toISOString(),
      };
      entries.unshift(entry);
      save();
      return entry;
    },

    get: (id) => entries.find((e) => e.id === id) || null,

    remove(id) {
      const before = entries.length;
      entries = entries.filter((e) => e.id !== id);
      if (entries.length !== before) save();
      return entries.length !== before;
    },
  };
}
