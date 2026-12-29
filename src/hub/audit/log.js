import fs from 'node:fs';
import path from 'node:path';

const MAX_FIELD = 500;
const READ_LIMIT = 500;

const trim = (value) => (typeof value === 'string' ? value.slice(0, MAX_FIELD) : value);

/**
 * Append-only record of cross-session actions: messages, receipts, task changes, approvals and
 * deliveries. One JSON object per line; transcripts hold the detail, linked by session id.
 */
export function createAuditLog(file) {
  return {
    record(event, fields = {}) {
      const entry = { at: new Date().toISOString(), event };
      for (const [key, value] of Object.entries(fields)) {
        if (value !== undefined && value !== null && value !== '') entry[key] = trim(value);
      }
      try {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.appendFileSync(file, `${JSON.stringify(entry)}\n`);
      } catch {
        // Auditing never blocks the action it records
      }
      return entry;
    },

    /** Newest entries first, optionally only those naming a task, approval or ref. */
    read({ limit = 200, match = null } = {}) {
      let lines;
      try {
        lines = fs.readFileSync(file, 'utf8').trimEnd().split('\n');
      } catch {
        return [];
      }
      const entries = [];
      for (let i = lines.length - 1; i >= 0 && entries.length < Math.min(limit, READ_LIMIT); i -= 1) {
        if (match && !lines[i].includes(match)) continue;
        try {
          entries.push(JSON.parse(lines[i]));
        } catch {
          // Skip a torn line
        }
      }
      return entries;
    },
  };
}
