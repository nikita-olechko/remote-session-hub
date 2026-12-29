import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRegistry } from '../src/hub/machines/registry.js';

test('dispatch delivers a command to a waiting poll and resolves with the result', async () => {
  const registry = createRegistry();
  const poll = registry.poll({ id: 'desk', name: 'DESK', projects: [{ id: 'p1' }] });
  assert.equal(registry.list()[0].online, true);

  const dispatched = registry.dispatch('desk', { type: 'launch', projectId: 'p1' });
  const [command] = await poll;
  assert.equal(command.projectId, 'p1');

  registry.complete({ id: command.id, ok: true, message: 'started' });
  assert.deepEqual(await dispatched, { ok: true, message: 'started', sessionName: undefined, retry: false, existing: undefined });
});

test('a new poll releases the previous one empty and receives queued commands', async () => {
  const registry = createRegistry();
  const first = registry.poll({ id: 'desk', name: 'DESK' });
  const second = registry.poll({ id: 'desk', name: 'DESK' });
  assert.deepEqual(await first, []);

  registry.dispatch('desk', { type: 'launch', projectId: 'p1' });
  assert.equal((await second).length, 1);
});

test('requeued commands go to the waiting poll', async () => {
  const registry = createRegistry();
  const poll = registry.poll({ id: 'desk', name: 'DESK' });
  registry.requeue('desk', [{ id: 'x', type: 'launch' }]);
  const [command] = await poll;
  assert.equal(command.id, 'x');
});

test('dispatch to an unknown machine rejects', async () => {
  await assert.rejects(createRegistry().dispatch('nope', { type: 'launch' }));
});
