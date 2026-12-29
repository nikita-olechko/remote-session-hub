const MAX_SCRIPTS = 300;
const KINDS = new Set(['task', 'startup', 'process', 'connector']);
const STATES = new Set(['running', 'ready', 'enabled', 'disabled']);

const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : null);
const count = (value) => (Number.isFinite(value) ? Math.max(0, Math.round(value)) : null);

function sanitizeProcess(p) {
  return { pid: count(p.pid), name: text(p.name, 200), command: text(p.command, 2000), started: text(p.started, 40), memoryMb: count(p.memoryMb) };
}

function sanitizeEntry(s) {
  const owner = s.owner && typeof s.owner === 'object' ? { name: text(s.owner.name, 200), path: text(s.owner.path, 400), remote: text(s.owner.remote, 300) } : null;
  const result = s.lastResult && typeof s.lastResult === 'object'
    ? { ok: typeof s.lastResult.ok === 'boolean' ? s.lastResult.ok : null, text: text(s.lastResult.text, 300), code: count(s.lastResult.code) }
    : null;
  return {
    id: text(s.id, 80),
    kind: KINDS.has(s.kind) ? s.kind : 'process',
    source: text(s.source, 80),
    name: text(s.name, 300),
    folder: text(s.folder, 300),
    state: STATES.has(s.state) ? s.state : 'ready',
    trigger: text(s.trigger, 500),
    nextRun: text(s.nextRun, 40),
    lastRun: text(s.lastRun, 40),
    lastResult: result,
    missedRuns: count(s.missedRuns) || 0,
    command: text(s.command, 4000),
    workingDir: text(s.workingDir, 400),
    file: text(s.file, 400),
    owner,
    mine: s.mine === true,
    curated: s.curated === true,
    summary: text(s.summary, 1000),
    touches: Array.isArray(s.touches) ? s.touches.slice(0, 20).map((t) => text(t, 300)).filter(Boolean) : [],
    processes: Array.isArray(s.processes) ? s.processes.slice(0, 20).filter((p) => p && typeof p === 'object').map(sanitizeProcess) : [],
  };
}

/** Keeps only the fields the Scripts page shows about a machine's scripts report. */
export function sanitizeScripts(report) {
  if (!report || typeof report !== 'object') return undefined;
  const items = Array.isArray(report.items) ? report.items : [];
  return {
    collectedAt: text(report.collectedAt, 40),
    error: text(report.error, 500),
    items: items.slice(0, MAX_SCRIPTS).filter((s) => s && typeof s === 'object' && typeof s.id === 'string').map(sanitizeEntry),
  };
}
