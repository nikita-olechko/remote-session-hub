import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { claudeProjectDir } from '../launch/running.js';

const RECENT_MS = 24 * 60 * 60 * 1000;

/** A short id put in a hand-off message so its arrival can be found in the receiving transcript. */
export const newHandoffRef = () => `h-${crypto.randomBytes(4).toString('hex')}`;

const textOf = (content) => (typeof content === 'string' ? content
  : Array.isArray(content) ? content.filter((b) => b.type === 'text').map((b) => b.text).join('\n') : '');

/** Whether one transcript holds `ref` as a user turn, and whether the session answered after it. */
function scan(file, ref) {
  let receivedAt = null;
  let replied = false;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line.includes(receivedAt ? '"assistant"' : ref)) continue;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    if (entry.isSidechain || !entry.message) continue;
    if (!receivedAt && entry.type === 'user' && textOf(entry.message.content).includes(ref)) receivedAt = entry.timestamp || true;
    else if (receivedAt && entry.type === 'assistant') {
      replied = true;
      break;
    }
  }
  return receivedAt ? { receivedAt, replied } : null;
}

/** The session in `dir` that received the hand-off `ref`, looking at transcripts changed in the last day. */
export function findReceipt(dir, ref, now = Date.now()) {
  const transcripts = claudeProjectDir(dir);
  if (!ref || !fs.existsSync(transcripts)) return null;
  for (const name of fs.readdirSync(transcripts).filter((f) => f.endsWith('.jsonl'))) {
    const file = path.join(transcripts, name);
    if (now - fs.statSync(file).mtimeMs > RECENT_MS) continue;
    const found = scan(file, ref);
    if (found) return { sessionId: name.slice(0, -'.jsonl'.length), ...found };
  }
  return null;
}
