import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findProject } from '../src/hub/machines/find-project.js';

const machine = (name, nameTag, online = true) => ({ id: name, name, nameTag, online, projects: [{ id: `${name}-p`, name: 'app' }] });
const registry = (...machines) => ({ list: () => machines });

test('the hub machine is preferred when no machine is named', () => {
  const r = registry(machine('laptop', 'laptop'), machine('desktop', ''));
  assert.equal(findProject(r, 'app').machine.name, 'desktop');
  assert.equal(findProject(r, 'app', 'laptop').machine.name, 'laptop');
});

test('an offline hub machine falls back to an online one', () => {
  const r = registry(machine('desktop', '', false), machine('laptop', 'laptop'));
  assert.equal(findProject(r, 'app').machine.name, 'laptop');
});
