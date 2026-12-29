import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toMessage } from '../src/agent/relay/transcript.js';

const entry = (type, content, extra = {}) => ({ type, uuid: 'u1', timestamp: 't', message: { content }, ...extra });

test('transcript entries become chat lines', () => {
  assert.deepEqual(toMessage(entry('user', 'add Radiohead')), { id: 'u1', role: 'user', text: 'add Radiohead', at: 't' });
  assert.equal(toMessage(entry('assistant', [{ type: 'text', text: 'Added.' }, { type: 'tool_use', name: 'Bash', input: { description: 'Look up artist' } }])).text,
    'Added.\n→ Bash: Look up artist');
  assert.equal(toMessage(entry('user', [{ type: 'text', text: 'hi <system-reminder>x</system-reminder>' }])).text, 'hi');
});

test('tool results, metadata, commands and subagents are skipped', () => {
  assert.equal(toMessage(entry('user', [{ type: 'tool_result', content: 'ok' }])), null);
  assert.equal(toMessage(entry('user', '<command-name>/clear</command-name>')), null);
  assert.equal(toMessage(entry('user', 'x', { isMeta: true })), null);
  assert.equal(toMessage(entry('assistant', [{ type: 'text', text: 'y' }], { isSidechain: true })), null);
  assert.equal(toMessage(entry('assistant', [{ type: 'thinking', thinking: 'z' }])), null);
  assert.equal(toMessage({ type: 'mode', mode: 'x' }), null);
});
