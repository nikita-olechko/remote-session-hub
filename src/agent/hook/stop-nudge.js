#!/usr/bin/env node
// Stop hook: once per turn, when a session with an open task ends on a question, reminds it of the
// decide-or-ask rule so it either continues or marks the task waiting on a named gate.
import fs from 'node:fs';
import { agentRequest } from '../hub/request.js';
import { answer, readHookInput } from './input.js';

const REASON = 'You ended on a question while a task is open. Per the decide-or-ask rule: if this is a gate only the user can clear (sign-in, a code, an approval, a plan), mark it with `task wait <id> "<what>"` (request approvals with `approval request`) and stop. Otherwise pick the option you recommend, note why on the task, and carry on.';

/** The text of the last assistant message in a transcript. */
function lastAssistantText(file) {
  const lines = fs.readFileSync(file, 'utf8').trimEnd().split('\n');
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    let entry;
    try {
      entry = JSON.parse(lines[i]);
    } catch {
      continue;
    }
    if (entry.type !== 'assistant' || entry.isSidechain) continue;
    const content = entry.message?.content;
    const text = Array.isArray(content) ? content.filter((b) => b.type === 'text').map((b) => b.text).join('\n') : String(content || '');
    if (text.trim()) return text.trim();
  }
  return '';
}

try {
  const input = await readHookInput();
  if (!input.stop_hook_active && input.transcript_path && fs.existsSync(input.transcript_path)) {
    const text = lastAssistantText(input.transcript_path);
    if (/\?\s*$/.test(text)) {
      const { items } = await agentRequest('/api/agent/todos/list', { sessionId: input.session_id }, { timeoutMs: 5_000 });
      if (items?.some((t) => t.status === 'open')) answer({ decision: 'block', reason: REASON });
    }
  }
} catch {
  // Never keep a session from stopping because of this hook
}
process.exit(0);
