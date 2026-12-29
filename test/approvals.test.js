import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApprovalStore } from '../src/hub/approvals/store.js';
import { agentApprovalRoutes, approvalRoutes } from '../src/hub/routes/approvals.js';
import { gateFor, refusal } from '../src/agent/hook/gate-rules.js';
import { call, fakeRegistry, hubStores, tempFile } from './support/hub-fixtures.js';

test('an approval is requested, granted with a narrowed scope, used once, and cannot be reused', () => {
  const store = createApprovalStore(tempFile('approvals.json'));
  const item = store.request({ action: 'Redeploy web-app', project: 'server', sessionName: 'nas' });
  assert.match(item.id, /^a-[0-9a-f]{6}$/);
  assert.equal(store.use(item.id, {}), null, 'a pending approval cannot be used');
  const granted = store.decide(item.id, { approve: true, action: 'Redeploy web-app only' });
  assert.equal(granted.status, 'granted');
  assert.equal(granted.action, 'Redeploy web-app only');
  assert.equal(store.decide(item.id, { approve: false }), null, 'a decided approval cannot be decided again');
  assert.equal(store.use(item.id, { sessionName: 'nas' }).status, 'used');
  assert.equal(store.use(item.id, {}), null);
  assert.throws(() => store.request({ action: '  ' }), /exactly/);
});

test('a granted approval expires after its day', () => {
  const store = createApprovalStore(tempFile('approvals.json'), -1);
  const item = store.request({ action: 'Delete old snapshots' });
  store.decide(item.id, { approve: true });
  assert.equal(store.get(item.id).status, 'expired');
});

test('sessions request and check approvals; only the owner route decides, and the session is told', async () => {
  const registry = fakeRegistry([{ id: 'desk', name: 'Desk', online: true, projects: [], sessions: [{ id: 's-nas', name: 'server', projectId: 'p-nas', canMessage: true }] }]);
  const stores = hubStores(registry);
  const agent = agentApprovalRoutes({ ...stores, registry, requireAgent: () => {} });
  const owner = approvalRoutes({ ...stores, registry, requireSession: () => {} });
  assert.equal(Object.keys(agent).some((r) => r.includes('decide')), false, 'no agent route can grant');

  const task = stores.todos.add({ text: 'Upgrade photos app', sessionId: 's-nas', sessionName: 'server', machineId: 'desk', projectId: 'p-nas' });
  const requested = (await call(agent, 'POST /api/agent/approvals/request', { action: 'midclt call app.upgrade photos', taskId: task.id, sessionId: 's-nas', sessionName: 'server' })).body.item;
  assert.equal(stores.todos.get(task.id).status, 'waiting');
  assert.equal((await call(agent, 'POST /api/agent/approvals/check', { id: requested.id })).body.valid, false);

  await call(owner, 'POST /api/approvals/decide', { id: requested.id, approve: true });
  assert.equal(stores.todos.get(task.id).status, 'open');
  const notice = stores.inbox.pending()[0];
  assert.equal(notice.sessionId, 's-nas');
  assert.match(notice.message, new RegExp(`Approval ${requested.id} granted`));
  assert.equal((await call(agent, 'POST /api/agent/approvals/check', { id: requested.id })).body.valid, true);
  assert.equal((await call(agent, 'POST /api/agent/approvals/use', { id: requested.id })).body.item.status, 'used');
  await assert.rejects(call(agent, 'POST /api/agent/approvals/use', { id: requested.id }), /already used/);
  assert.ok(stores.audit.read({ match: requested.id }).some((e) => e.event === 'approval-granted'));
});

test('the gate refuses gated commands without a granted approval and ignores the rest', () => {
  assert.equal(gateFor('git status'), null);
  assert.equal(gateFor('midclt call app.query'), null, 'read-only NAS calls are not gated');
  const push = gateFor('git push --force origin main');
  assert.ok(push);
  assert.match(refusal(push, null), /approval request/);
  const cited = gateFor('midclt call -j app.update web-app {} # a-1a2b3c');
  assert.equal(cited.approvalId, 'a-1a2b3c');
  assert.match(refusal(cited, { status: 'used' }), /is used/);
  assert.equal(refusal(cited, { status: 'granted' }), null);
  assert.ok(gateFor('gh ssh-key add key.pub --title phone'));
});

test('an approval can only be used by the machine and session that requested it', () => {
  const store = createApprovalStore(tempFile('approvals-bound.json'));
  const item = store.request({ action: 'git push --force origin main', machineId: 'desk', sessionId: 's1', sessionName: 'a' });
  store.decide(item.id, { approve: true });
  assert.equal(store.use(item.id, { machineId: 'laptop', sessionId: 's1' }), null, 'another machine');
  assert.equal(store.use(item.id, { machineId: 'desk', sessionId: 's2' }), null, 'another session');
  assert.equal(store.use(item.id, { machineId: 'desk', sessionId: 's1' }).status, 'used');
});
