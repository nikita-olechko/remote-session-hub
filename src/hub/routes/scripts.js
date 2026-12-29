import { sendJson } from '../http/respond.js';

const PENDING = new Set(['scheduled', 'starting', 'failed']);

/** Scheduled prompts and messages the hub will send, as Scripts page entries on their machine. */
function promptEntries(tasks) {
  return tasks.filter((t) => PENDING.has(t.status)).map((t) => ({
    id: `prompt-${t.id}`,
    machineId: t.machineId,
    kind: 'connector',
    source: 'Connector',
    name: t.kind === 'message' ? `Message to ${t.sessionName || 'a session'}` : `Scheduled prompt: ${t.projectName}${t.label ? ` (${t.label})` : ''}`,
    state: 'ready',
    trigger: t.asap ? 'As soon as usage allows (estimated time)' : 'Once, at the scheduled time',
    nextRun: t.runAt,
    lastRun: null,
    lastResult: t.status === 'failed' ? { ok: false, text: t.note || t.result?.message || 'Failed' } : null,
    command: t.prompt,
    workingDir: null,
    owner: { name: t.projectName, path: null, remote: null },
    mine: true,
    curated: true,
    summary: t.kind === 'message'
      ? 'Types this message into the running session\'s terminal at the scheduled time.'
      : 'Opens a Remote Control session in the project with this prompt at the scheduled time.',
    touches: ['remote-session-hub hub schedules (~/.remote-session-hub/schedules.json)', t.kind === 'message' ? 'the session\'s terminal' : 'a new terminal running claude --remote-control'],
    processes: [],
  }));
}

export function scriptRoutes({ registry, store, requireSession }) {
  return {
    'GET /api/scripts': (req, res) => {
      requireSession(req);
      const prompts = promptEntries(store.list());
      const machines = registry.scripts().map((m) => ({
        ...m,
        items: [...prompts.filter((p) => p.machineId === m.machineId).map(({ machineId, ...p }) => p), ...m.items],
      }));
      sendJson(res, 200, { machines });
    },
  };
}
