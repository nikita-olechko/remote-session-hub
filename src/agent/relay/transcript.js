import fs from 'node:fs';
import path from 'node:path';
import { claudeProjectDir } from '../launch/running.js';

const MAX_MESSAGES = 60;
const MAX_TEXT = 4000;
const TAIL_BYTES = 2 * 1024 * 1024;

const stripReminders = (text) => text.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '').trim();
const clip = (text) => (text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}…` : text);

/** Last part of a transcript file; the first, possibly cut, line is dropped. */
function tailLines(file) {
  const { size } = fs.statSync(file);
  const start = Math.max(0, size - TAIL_BYTES);
  const fd = fs.openSync(file, 'r');
  try {
    const buffer = Buffer.alloc(size - start);
    fs.readSync(fd, buffer, 0, buffer.length, start);
    const lines = buffer.toString('utf8').split('\n');
    return start > 0 ? lines.slice(1) : lines;
  } finally {
    fs.closeSync(fd);
  }
}

function userText(content) {
  if (typeof content === 'string') return content.startsWith('<') ? '' : stripReminders(content);
  if (!Array.isArray(content) || content.some((b) => b.type === 'tool_result')) return '';
  return stripReminders(content.filter((b) => b.type === 'text').map((b) => b.text).join('\n'));
}

function assistantText(content) {
  if (!Array.isArray(content)) return '';
  return content.map((b) => {
    if (b.type === 'text') return b.text;
    if (b.type === 'tool_use') return `→ ${b.name}${b.input?.description ? `: ${b.input.description}` : ''}`;
    return '';
  }).filter(Boolean).join('\n');
}

/** A chat line from a transcript entry, or null for tool results, metadata and subagents. */
export function toMessage(entry) {
  if (entry.isSidechain || entry.isMeta || !entry.message) return null;
  const role = entry.type === 'user' ? 'user' : entry.type === 'assistant' ? 'assistant' : null;
  if (!role) return null;
  const text = role === 'user' ? userText(entry.message.content) : assistantText(entry.message.content);
  return text ? { id: entry.uuid, role, text: clip(text), at: entry.timestamp || null } : null;
}

/** Recent user and assistant messages of a saved chat, oldest first. */
export function readConversation(dir, sessionId) {
  const file = path.join(claudeProjectDir(dir), `${sessionId}.jsonl`);
  if (!fs.existsSync(file)) return [];
  const messages = [];
  for (const line of tailLines(file)) {
    if (!line.trim()) continue;
    try {
      const message = toMessage(JSON.parse(line));
      if (message) messages.push(message);
    } catch {
      // Line still being written.
    }
  }
  return messages.slice(-MAX_MESSAGES);
}
