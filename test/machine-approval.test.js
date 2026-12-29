import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMachineApproval } from '../src/hub/auth/machine-approval.js';
import { generateTotp, randomBase32Secret } from '../src/shared/totp.js';

const setup = (hub) => {
  const saved = [];
  return { approval: createMachineApproval(hub, { persist: (h) => saved.push(structuredClone(h.approvedMachines)) }), saved };
};

test('without a TOTP secret every machine is approved', () => {
  const { approval, saved } = setup({ totpSecret: null, approvedMachines: [], machineKeys: {} });
  assert.equal(approval.isApproved('laptop', undefined), true);
  assert.deepEqual(approval.register('laptop'), { status: 'approved', key: null });
  assert.equal(saved.length, 0);
});

test('a valid code approves the machine and issues a key bound to it', () => {
  const hub = { totpSecret: randomBase32Secret(), approvedMachines: [], machineKeys: {} };
  const { approval, saved } = setup(hub);
  assert.equal(approval.isApproved('laptop', undefined), false);
  const { status, key } = approval.register('laptop', generateTotp(hub.totpSecret));
  assert.equal(status, 'approved');
  assert.deepEqual(saved, [['laptop']]);
  assert.equal(approval.isApproved('laptop', key), true);
  assert.equal(approval.isApproved('laptop', 'wrong'), false);
  assert.equal(approval.isApproved('laptop', undefined), false);
  assert.equal(approval.isApproved('desktop', key), false);
});

test('wrong, missing and reused codes are rejected, then registration is throttled', () => {
  const hub = { totpSecret: randomBase32Secret(), approvedMachines: [], machineKeys: {} };
  const { approval } = setup(hub);
  const code = generateTotp(hub.totpSecret);
  assert.equal(approval.register('a', code).status, 'approved');
  assert.equal(approval.register('b', code).status, 'invalid');
  assert.equal(approval.register('b').status, 'invalid');
  for (let i = 0; i < 10; i++) approval.register('b', '000000');
  assert.equal(approval.register('b', generateTotp(hub.totpSecret)).status, 'blocked');
});
