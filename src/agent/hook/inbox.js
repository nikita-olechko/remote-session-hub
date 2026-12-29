#!/usr/bin/env node
// UserPromptSubmit hook: adds the messages the hub holds for this session to the turn, so sessions
// without a terminal (and busy ones) get them at their next turn.
import { answer, readHookInput, takeInbox } from './input.js';

try {
  const input = await readHookInput();
  const held = await takeInbox(input.session_id || process.env.CLAUDE_CODE_SESSION_ID, 'turn');
  if (held) answer({ hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: held } });
} catch {
  // Never block a prompt
}
process.exit(0);
