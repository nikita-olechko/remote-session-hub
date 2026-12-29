import { createLogger } from '../shared/log.js';
import { pruneAttachments } from './attachments/receive.js';
import { launch } from './commands/launch.js';
import { relayCheck, relayConversation, relayMessage } from './commands/relay.js';
import { restartDisconnected } from './commands/restart-disconnected.js';
import { resumeTask } from './commands/resume-task.js';
import { listFolders } from './commands/list-folders.js';
import { machineInfo } from './machine-info.js';
import { newProject } from './commands/new-project.js';
import { runPrompt } from './commands/run-prompt.js';
import { sendMessage } from './commands/send-message.js';
import { pruneSessionFiles } from './launch/launcher.js';
import { browsableRoots } from './folders/resolve.js';
import { createCatalog } from './projects/catalog.js';
import { machineId, sessionMachineTag } from './projects/identity.js';
import { createScriptMonitor } from './scripts/monitor.js';
import { listActiveSessions } from './sessions/active.js';

const log = createLogger('agent');
const RESCAN_MS = 5 * 60 * 1000;
const POLL_TIMEOUT_MS = 40_000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function createHubClient(config) {
  const base = config.hubUrl.replace(/\/+$/, '');
  const post = (route, body, timeout = 15_000) => fetch(`${base}${route}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.token}`, 'X-Machine-Id': machineId(config.machineName), ...(config.machineKey && { 'X-Machine-Key': config.machineKey }) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeout),
  });
  return {
    poll: (body) => post('/api/agent/poll', body, POLL_TIMEOUT_MS),
    result: (body) => post('/api/agent/result', body),
  };
}

const projectHandlers = { launch, 'run-prompt': runPrompt, 'relay-message': relayMessage, 'relay-conversation': relayConversation, 'relay-check': relayCheck };
const machineHandlers = { 'send-message': sendMessage, 'list-folders': listFolders, 'new-project': newProject, 'restart-disconnected': restartDisconnected, 'resume-task': resumeTask };

async function handleCommand(command, { catalog, config }) {
  if (machineHandlers[command.type]) return machineHandlers[command.type](command, { catalog, config });
  const handler = projectHandlers[command.type];
  if (!handler) return { ok: false, message: `Unknown command ${command.type}` };
  catalog.refresh();
  const project = catalog.get(command.projectId);
  if (!project) return { ok: false, message: 'Project no longer exists on this machine' };
  return handler(command, project, config);
}

export function startAgent(config) {
  if (!config.token) throw new Error('Agent is not initialised; run: npm run cli -- init-agent');
  const id = machineId(config.machineName);
  const hub = createHubClient(config);
  const catalog = createCatalog(config.roots);
  const roots = browsableRoots(config.roots);
  log.info(`machine "${config.machineName}" (${id}): ${catalog.refresh()} projects`);
  pruneSessionFiles();
  pruneAttachments();
  setInterval(() => catalog.refresh(), RESCAN_MS).unref();
  const scriptMonitor = createScriptMonitor({ roots: config.roots, catalog });
  scriptMonitor.start();

  const run = (command) => handleCommand(command, { catalog, config })
    .catch((error) => ({ ok: false, message: error.message }))
    .then((result) => hub.result({ id: command.id, ...result }))
    .catch((error) => log.error(`reporting result failed: ${error.message}`));

  (async () => {
    let backoff = 1000;
    let sentScripts = -1;
    let info = machineInfo(config);
    setInterval(() => { info = machineInfo(config); }, RESCAN_MS).unref();
    for (;;) {
      try {
        const sessions = (() => {
          try {
            return listActiveSessions(catalog);
          } catch {
            return [];
          }
        })();
        const scan = scriptMonitor.snapshot();
        const scripts = scan.version !== sentScripts ? { items: scan.scripts, collectedAt: scan.collectedAt, error: scan.error } : undefined;
        const res = await hub.poll({ id, name: config.machineName, nameTag: sessionMachineTag(config), projects: catalog.publicList(), roots, sessions, scripts, info });
        if (res.status === 401) throw new Error('hub rejected the agent token');
        if (!res.ok) throw new Error(`hub responded ${res.status}`);
        const { commands } = await res.json();
        commands.forEach(run);
        if (scripts) sentScripts = scan.version;
        backoff = 1000;
      } catch (error) {
        sentScripts = -1;
        if (error.name !== 'TimeoutError') log.warn(`poll failed: ${error.message}; retrying in ${backoff / 1000}s`);
        await sleep(backoff);
        backoff = Math.min(backoff * 2, 60_000);
      }
    }
  })();
}
