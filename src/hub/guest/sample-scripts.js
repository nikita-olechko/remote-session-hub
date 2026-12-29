const HOUR_MS = 60 * 60 * 1000;
const at = (hours) => new Date(Date.now() + hours * HOUR_MS).toISOString();

const owner = (project) => ({ name: project, path: `~/code/${project}`, remote: `github.com/example/${project}` });

const entry = (fields) => ({
  folder: null, nextRun: null, lastRun: null, lastResult: null, missedRuns: 0, workingDir: null, file: null,
  owner: null, mine: true, curated: true, touches: [], processes: [], ...fields,
});

const DESKTOP = [
  entry({
    id: 'task-import', kind: 'task', source: 'Task Scheduler', name: 'Nightly import', folder: '\\data-pipeline\\',
    state: 'ready', trigger: 'Daily at 02:00', nextRun: at(9), lastRun: at(-15), lastResult: { ok: true, text: 'Completed', code: 0 },
    command: 'python -m pipeline.import --all', workingDir: '~/code/data-pipeline', owner: owner('data-pipeline'),
    summary: 'Pulls yesterday\'s orders and refreshes the reporting tables.',
    touches: ['orders database on localhost:5432', 'api.example-payments.com'],
  }),
  entry({
    id: 'task-report', kind: 'task', source: 'Task Scheduler', name: 'Weekly sales report', folder: '\\data-pipeline\\',
    state: 'ready', trigger: 'Weekly on Monday at 08:00', nextRun: at(60), lastRun: at(-108),
    lastResult: { ok: false, text: 'Skipped: an instance was already running', code: null },
    command: 'python -m pipeline.report --email', workingDir: '~/code/data-pipeline', owner: owner('data-pipeline'),
    summary: 'Builds the weekly sales summary and emails it to the team.', touches: ['smtp.example.com'],
  }),
  entry({
    id: 'startup-agent', kind: 'startup', source: 'Startup folder', name: 'Support agent worker', state: 'enabled',
    trigger: 'At logon', command: 'node worker.js', workingDir: '~/code/support-agent', owner: owner('support-agent'),
    summary: 'Starts the support-ticket worker when the machine signs in.',
  }),
  entry({
    id: 'proc-storefront', kind: 'process', source: 'Background process', name: 'storefront dev server', state: 'running',
    trigger: 'Started by hand', command: 'npm run dev', workingDir: '~/code/storefront', owner: owner('storefront'),
    summary: 'Local preview of the shop.', touches: ['listens on 5173'],
    processes: [{ pid: 4120, name: 'node.exe', command: 'node vite --host', started: at(-3), memoryMb: 180 }],
  }),
  entry({
    id: 'proc-agent', kind: 'process', source: 'Background process', name: 'support-agent worker', state: 'running',
    trigger: 'Started by Support agent worker', command: 'node worker.js', workingDir: '~/code/support-agent',
    owner: owner('support-agent'), summary: 'Drafts replies to new support tickets.',
    touches: ['helpdesk.example.com', 'queue on localhost:6379'],
    processes: [{ pid: 3388, name: 'node.exe', command: 'node worker.js', started: at(-26), memoryMb: 95 }],
  }),
  entry({
    id: 'connector-scheduler', kind: 'connector', source: 'Connector', name: 'Usage window scheduler', state: 'ready',
    trigger: 'Two minutes after each usage window resets', nextRun: at(2.5), lastRun: at(-2.5),
    lastResult: { ok: true, text: 'Started a new window', code: null }, command: 'claude -p "hi" --model haiku',
    summary: 'Starts a usage window as soon as the last one resets, aligned to fixed reset times.',
  }),
  entry({
    id: 'other-backup', kind: 'task', source: 'Task Scheduler', name: 'Cloud backup', folder: '\\', state: 'ready',
    trigger: 'Daily at 23:30', nextRun: at(5), lastRun: at(-19), lastResult: { ok: true, text: 'Completed', code: 0 },
    command: 'backup.exe --scheduled', mine: false, curated: false, summary: 'Backs up documents to the cloud.',
  }),
];

const LAPTOP = [
  entry({
    id: 'laptop-sync', kind: 'startup', source: 'Run registry key', name: 'marketing-site preview', state: 'disabled',
    trigger: 'At logon', command: 'npm run preview', workingDir: '~/code/marketing-site', owner: owner('marketing-site'),
    summary: 'Serves the built marketing site locally.',
  }),
];

/** Sample Scripts page shown to guests in place of the owner's machines. */
export function sampleScripts() {
  const collectedAt = at(-0.01);
  return [
    { machineId: 'desktop', machineName: 'desktop', online: true, collectedAt, error: null, items: DESKTOP },
    { machineId: 'laptop', machineName: 'laptop', online: false, collectedAt: at(-5), error: null, items: LAPTOP },
  ];
}
