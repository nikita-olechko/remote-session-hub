import crypto from 'node:crypto';
import { describeEndpoints } from './endpoints.js';
import { pathsIn } from './owner.js';
import { createProcessTree, processLabel, runsAction } from './processes.js';
import { describeResult, describeTriggers } from './triggers.js';

const id = (...parts) => crypto.createHash('sha1').update(parts.join('\n')).digest('hex').slice(0, 16);

const commandOf = (action) => (action?.execute ? [action.execute.includes(' ') ? `"${action.execute}"` : action.execute, action.arguments].filter(Boolean).join(' ') : action?.command || '');

const processInfo = (p) => ({ pid: p.pid, name: processLabel(p), command: p.commandLine || p.exe || '', started: p.started, memoryMb: p.memoryMb });

/**
 * Turns a raw snapshot (tasks, startup items, processes, TCP endpoints) into Scripts page entries.
 * `ctx` supplies the owner resolver, curated notes, configured roots, host names and the agent's
 * own pid and session-wrapper path, whose processes are left out.
 */
export function buildScripts(raw, ctx) {
  const tree = createProcessTree(raw.tree || []);
  const rootPrefixes = ctx.roots.map((r) => r.toLowerCase().replace(/\\?$/, '\\'));
  const inRoots = (paths) => paths.some((p) => rootPrefixes.some((r) => p.toLowerCase().startsWith(r)));
  const wrapper = ctx.runSession.toLowerCase();

  const candidates = (raw.processes || []).filter((p) =>
    !String(p.commandLine || '').toLowerCase().includes(wrapper)
    && !tree.underClaude(p.pid)
    && !tree.under(p.pid, ctx.selfPid));
  const claimed = new Set();
  const groupFrom = (root) => {
    const members = [root, ...candidates.filter((p) => p !== root && !claimed.has(p.pid) && tree.under(p.pid, root.pid))];
    members.forEach((p) => claimed.add(p.pid));
    return members;
  };

  function describe(entry, { paths, pids = [] }) {
    const owner = ctx.ownerOf(paths);
    const note = ctx.noteFor(entry.name, entry.command);
    const endpoints = describeEndpoints(pids, raw.tcp || [], { processName: tree.name, hostName: ctx.hostName });
    return {
      ...entry,
      owner,
      mine: Boolean(owner) || inRoots(paths),
      summary: note?.summary || entry.summary || '',
      touches: [...(note?.touches || []), ...endpoints],
      curated: Boolean(note),
    };
  }

  const tasks = (raw.tasks || []).map((t) => {
    const actions = t.actions || [];
    const action = actions.find((a) => a.execute) || actions[0];
    const roots = candidates.filter((p) => !claimed.has(p.pid) && actions.some((a) => runsAction(p, a)));
    const processes = roots.flatMap(groupFrom);
    const running = t.state === 'Running' || processes.length > 0;
    return describe({
      id: id('task', t.path, t.name),
      kind: 'task',
      source: 'Task Scheduler',
      name: t.name,
      folder: t.path === '\\' ? null : t.path,
      state: t.state === 'Disabled' ? 'disabled' : running ? 'running' : 'ready',
      trigger: describeTriggers(t.triggers),
      nextRun: t.nextRun,
      lastRun: t.lastRun,
      lastResult: t.lastRun ? describeResult(t.lastResult) : describeResult(0x41303),
      missedRuns: t.missedRuns || 0,
      command: action?.execute ? commandOf(action) : action?.com ? `COM handler ${action.com}` : '',
      workingDir: action?.workingDir || null,
      summary: t.description || '',
      processes: processes.map(processInfo),
    }, { paths: pathsIn(action?.workingDir, action?.execute, action?.arguments), pids: processes.map((p) => p.pid) });
  });

  const startup = (raw.startup || []).map((s) => {
    const command = s.command || commandOf(s);
    return describe({
      id: id('startup', s.source, s.scope, s.name),
      kind: 'startup',
      source: s.source === 'Run key' ? `Run key (${s.scope})` : `Startup folder (${s.scope})`,
      name: s.name,
      state: s.enabled === false ? 'disabled' : 'enabled',
      trigger: 'At logon',
      command,
      workingDir: s.workingDir || null,
      file: s.file || null,
      processes: [],
    }, { paths: pathsIn(s.workingDir, s.execute, s.arguments, s.command) });
  });

  const loose = candidates.filter((p) => !claimed.has(p.pid));
  const looseSet = new Set(loose.map((p) => p.pid));
  const processes = loose
    .filter((p) => !tree.ancestors(p.pid).some((a) => looseSet.has(a.pid)))
    .map((root) => {
      const members = groupFrom(root);
      const parent = tree.ancestors(root.pid)[0];
      return describe({
        id: id('process', root.commandLine || root.exe),
        kind: 'process',
        source: 'Process',
        name: processLabel(root),
        state: 'running',
        trigger: parent ? `Started by ${parent.name.replace(/\.exe$/i, '')} (pid ${parent.pid})` : 'Runs on its own (whatever started it has exited)',
        lastRun: root.started,
        command: root.commandLine || root.exe || '',
        workingDir: null,
        processes: members.map(processInfo),
      }, { paths: members.flatMap((p) => pathsIn(p.exe, p.commandLine)), pids: members.map((p) => p.pid) });
    });

  return [...tasks, ...startup, ...processes];
}
