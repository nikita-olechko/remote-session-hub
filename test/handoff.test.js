import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, test } from 'node:test';
import { claudeProjectDir } from '../src/agent/launch/running.js';
import { findReceipt, newHandoffRef } from '../src/agent/relay/receipt.js';
import { describeReceipt, describeSession } from '../src/cli/commands/handoff-format.js';

const write = (dir, id, entries) => {
  const folder = claudeProjectDir(dir);
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, `${id}.jsonl`), entries.map((e) => JSON.stringify(e)).join('\n') + '\n');
};

test('hand-off refs are short and unique', () => {
  const a = newHandoffRef();
  assert.match(a, /^h-[0-9a-f]{8}$/);
  assert.notEqual(a, newHandoffRef());
});

test('a hand-off is found in the transcript that received it, with whether it was answered', () => {
  const dir = path.join(process.env.SESSION_HUB_HOME, `receipt-test-${process.pid}`);
  after(() => fs.rmSync(claudeProjectDir(dir), { recursive: true, force: true }));
  write(dir, 'other', [{ type: 'user', message: { content: 'unrelated' } }]);
  write(dir, 'taker', [
    { type: 'user', timestamp: 't1', message: { content: '[Hand-off h-0011aabb from "x" on DESK]\n\nback up receipts' } },
  ]);
  assert.deepEqual(findReceipt(dir, 'h-0011aabb'), { sessionId: 'taker', receivedAt: 't1', replied: false });
  write(dir, 'taker', [
    { type: 'user', timestamp: 't1', message: { content: [{ type: 'text', text: 'h-0011aabb' }] } },
    { type: 'assistant', message: { content: [{ type: 'text', text: 'On it.' }] } },
  ]);
  assert.equal(findReceipt(dir, 'h-0011aabb').replied, true);
  assert.equal(findReceipt(dir, 'h-99999999'), null);
});

test('ping and receipt lines', () => {
  assert.equal(describeSession({ running: false, machine: 'DESK' }), 'No session is running in that project on DESK.');
  assert.equal(describeSession({ running: true, machine: 'DESK', session: { name: 'nas', status: 'busy', canMessage: true } }), '"nas" on DESK is busy.');
  assert.match(describeReceipt('h-1', null), /has not reached/);
  assert.match(describeReceipt('h-1', { sessionId: 's', replied: true }), /received and answered/);
});

test('support sessions are named after their main session and keep it down the chain', async () => {
  const { supportSessionName, mainSessionOf, supportPreamble } = await import('../src/agent/support/role.js');
  assert.equal(supportSessionName('Windows allowlist!', 'DESK'), 'support - Windows allowlist - DESK');
  assert.equal(mainSessionOf('support - a - DESK', { SESSION_HUB_MAIN_SESSION: 'origin' }), 'origin');
  assert.equal(mainSessionOf('origin', {}), 'origin');
  assert.match(supportPreamble('origin', 'cli'), /never ask the user directly[\s\S]*close-session/);
});
