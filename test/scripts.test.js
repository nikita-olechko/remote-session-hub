import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildScripts } from '../src/agent/scripts/build.js';
import { describeEndpoints } from '../src/agent/scripts/endpoints.js';
import { processLabel, runsAction } from '../src/agent/scripts/processes.js';
import { describeResult, describeTriggers } from '../src/agent/scripts/triggers.js';
import { createRegistry } from '../src/hub/machines/registry.js';
import { sanitizeScripts } from '../src/hub/machines/scripts.js';

test('task triggers read as plain schedules', () => {
  assert.equal(describeTriggers([{ kind: 'Daily', start: '2026-11-01T09:00:00-08:00', daysInterval: 1 }]), 'Daily at 09:00');
  assert.equal(describeTriggers([{ kind: 'Weekly', start: '2026-11-01T03:00:00', weeksInterval: 1, daysOfWeek: 1 }]), 'Weekly on Sun at 03:00');
  assert.equal(describeTriggers([{ kind: 'Logon' }, { kind: 'Time', start: '2026-10-27T23:00:00', repeat: 'PT10M' }]), 'At logon; Every 10 min');
  assert.equal(describeTriggers([{ kind: 'Logon', delay: 'PT5M', enabled: false }]), 'At logon (after 5 min) (trigger off)');
  assert.equal(describeTriggers([]), 'No trigger (run by hand)');
});

test('task result codes are put in words', () => {
  assert.deepEqual(describeResult(0), { ok: true, text: 'Succeeded', code: 0 });
  assert.equal(describeResult(267009).text, 'Running');
  assert.equal(describeResult(2147946720).ok, null);
  assert.equal(describeResult(1).text, 'Exited with code 1');
  assert.equal(describeResult(2147942402).text, 'Failed: file not found');
  assert.equal(describeResult(0x8004ee04).text, 'Failed: 0x8004EE04');
});

test('process labels name the module or script that runs', () => {
  const label = (commandLine, name = 'python.exe') => processLabel({ name, commandLine });
  assert.equal(label('C:\\venv\\python.exe -u -m live.run --strategy rsi2_letf --mode paper'), 'live.run --strategy rsi2_letf');
  assert.equal(label('"C:\\venv\\pythonw.exe" -m dashboard.watchdog'), 'dashboard.watchdog');
  assert.equal(label('"node" "D:\\site\\node_modules\\.bin\\..\\vite\\bin\\vite.js" --host 0.0.0.0', 'node.exe'), 'vite.js');
  assert.equal(label('"C:\\nodejs\\node.exe" "C:\\nodejs/node_modules/npm/bin/npx-cli.js" vite --port 5173', 'node.exe'), 'npx vite --port 5173');
  assert.equal(label('powershell.exe -NoProfile -Command "Start-Process x"', 'powershell.exe'), 'powershell command');
});

test('a process belongs to a task when it runs the task\'s program and arguments', () => {
  const action = { execute: 'D:\\tradebot\\.venv\\Scripts\\pythonw.exe', arguments: '-m dashboard.watchdog' };
  assert.equal(runsAction({ commandLine: '"D:\\tradebot\\.venv\\Scripts\\pythonw.exe" -m dashboard.watchdog' }, action), true);
  assert.equal(runsAction({ commandLine: 'D:\\tradebot\\.venv\\Scripts\\python.exe -m dashboard.api' }, action), false);
  assert.equal(runsAction({ commandLine: 'anything' }, { execute: null }), false);
});

test('endpoints list listeners, local apps by name and remote hosts, skipping internal socket pairs', () => {
  const tcp = [
    { pid: 1, state: 'Listen', localAddress: '127.0.0.1', localPort: 8050 },
    { pid: 9, state: 'Listen', localAddress: '0.0.0.0', localPort: 7497 },
    { pid: 1, state: 'Established', localAddress: '127.0.0.1', localPort: 50001, remoteAddress: '127.0.0.1', remotePort: 7497 },
    { pid: 1, state: 'Established', localAddress: '127.0.0.1', localPort: 50010, remoteAddress: '127.0.0.1', remotePort: 50011 },
    { pid: 1, state: 'Established', localAddress: '127.0.0.1', localPort: 50011, remoteAddress: '127.0.0.1', remotePort: 50010 },
    { pid: 1, state: 'Established', localAddress: '10.0.0.5', localPort: 50020, remoteAddress: '1.2.3.4', remotePort: 443 },
  ];
  const names = { 9: 'broker' };
  assert.deepEqual(describeEndpoints([1], tcp, { processName: (pid) => names[pid], hostName: (ip) => (ip === '1.2.3.4' ? 'ntfy.example' : ip) }),
    ['listens on localhost:8050', 'connects to broker:7497', 'connects to ntfy.example:443']);
});

test('scripts group task processes under their task and leave out Claude helpers and session wrappers', () => {
  const raw = {
    tasks: [{
      path: '\\', name: 'Watchdog', state: 'Running', description: 'Keeps the API up',
      actions: [{ execute: 'D:\\code\\tradebot\\pythonw.exe', arguments: '-m dashboard.watchdog', workingDir: 'D:\\code\\tradebot' }],
      triggers: [{ kind: 'Logon' }], lastRun: '2026-11-30T19:20:00Z', lastResult: 0, nextRun: null,
    }],
    startup: [{ source: 'Run key', scope: 'user', name: 'Steam', command: '"C:\\Program Files\\Steam\\steam.exe" -silent', enabled: false }],
    processes: [
      { pid: 10, ppid: 2, name: 'pythonw.exe', commandLine: 'D:\\code\\tradebot\\pythonw.exe -m dashboard.watchdog', memoryMb: 20 },
      { pid: 11, ppid: 10, name: 'python.exe', commandLine: 'D:\\code\\tradebot\\python.exe -m dashboard.api', memoryMb: 500 },
      { pid: 12, ppid: 99, name: 'python.exe', commandLine: 'D:\\code\\tradebot\\python.exe -m live.run --strategy a', memoryMb: 900 },
      { pid: 13, ppid: 50, name: 'node.exe', commandLine: 'node D:\\code\\connector\\run-session.js', memoryMb: 20 },
      { pid: 14, ppid: 51, name: 'python.exe', commandLine: 'python mcp.py', memoryMb: 20 },
    ],
    tree: [
      { pid: 2, ppid: 0, name: 'svchost.exe' }, { pid: 10, ppid: 2, name: 'pythonw.exe' }, { pid: 11, ppid: 10, name: 'python.exe' },
      { pid: 12, ppid: 99, name: 'python.exe' }, { pid: 13, ppid: 50, name: 'node.exe' }, { pid: 51, ppid: 0, name: 'claude.exe' }, { pid: 14, ppid: 51, name: 'python.exe' },
    ],
    tcp: [{ pid: 11, state: 'Listen', localAddress: '127.0.0.1', localPort: 8050 }],
  };
  const scripts = buildScripts(raw, {
    roots: ['D:\\code'],
    ownerOf: (paths) => (paths.length ? { name: 'tradebot', path: 'D:\\code\\tradebot', remote: null } : null),
    noteFor: (name) => (name === 'Watchdog' ? { summary: 'Curated summary', touches: ['Broker'] } : null),
    hostName: (ip) => ip,
    selfPid: 1,
    runSession: 'D:\\code\\connector\\run-session.js',
  });
  const task = scripts.find((s) => s.kind === 'task');
  assert.equal(task.state, 'running');
  assert.deepEqual(task.processes.map((p) => p.pid), [10, 11]);
  assert.equal(task.summary, 'Curated summary');
  assert.deepEqual(task.touches, ['Broker', 'listens on localhost:8050']);
  assert.equal(task.lastResult.text, 'Succeeded');

  const loose = scripts.filter((s) => s.kind === 'process');
  assert.deepEqual(loose.map((s) => s.name), ['live.run --strategy a']);
  assert.equal(loose[0].trigger, 'Runs on its own (whatever started it has exited)');

  const steam = scripts.find((s) => s.kind === 'startup');
  assert.equal(steam.state, 'disabled');
  assert.equal(steam.mine, false);
});

test('the hub keeps each machine\'s last scripts report, trimmed to known fields', () => {
  const clean = sanitizeScripts({ collectedAt: '2026-11-30T19:00:00Z', items: [{ id: 'a', kind: 'weird', state: 'odd', name: 'x', touches: ['p', 5], secret: 'no' }, 'bad'] });
  assert.equal(clean.items.length, 1);
  assert.equal(clean.items[0].kind, 'process');
  assert.equal(clean.items[0].state, 'ready');
  assert.deepEqual(clean.items[0].touches, ['p']);
  assert.equal('secret' in clean.items[0], false);

  const registry = createRegistry();
  registry.poll({ id: 'desk', name: 'Desk', scripts: { items: [{ id: 'a', name: 'one' }] } });
  registry.poll({ id: 'desk', name: 'Desk' });
  assert.deepEqual(registry.scripts().map((m) => [m.machineName, m.items.length]), [['Desk', 1]]);
});
