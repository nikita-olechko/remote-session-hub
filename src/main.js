import fs from 'node:fs';
import { startAgent } from './agent/index.js';
import { startSessionCleanup } from './agent/sessions/cleanup/index.js';
import { startHub } from './hub/index.js';
import { loadConfig } from './shared/config.js';
import { createLogger } from './shared/log.js';
import { dataDir } from './shared/paths.js';
import { acquireLock } from './shared/single-instance.js';
import { startScheduler } from './scheduler/index.js';
import { startTunnel } from './tunnel/index.js';

export const EXIT_ALREADY_RUNNING = 3;

const log = createLogger('main');

fs.mkdirSync(dataDir, { recursive: true });
if (!acquireLock()) {
  log.warn('another instance is already running');
  process.exit(EXIT_ALREADY_RUNNING);
}

const config = loadConfig();
const services = [];

if (config.hub.enabled) {
  await startHub(config.hub);
  services.push('hub');
}
if (config.tunnel.enabled) {
  const tunnel = startTunnel(config.tunnel);
  process.on('exit', () => tunnel.stop());
  services.push('tunnel');
}
if (config.agent.enabled) {
  startAgent(config.agent);
  services.push('agent');
}
if (config.scheduler.enabled) {
  startScheduler(config.scheduler);
  services.push('scheduler');
}
if (config.agent.enabled && config.sessionCleanup.enabled) {
  startSessionCleanup(config.sessionCleanup);
  services.push('session cleanup');
}

if (!services.length) {
  log.error('nothing enabled; run: npm run cli -- help');
  process.exit(1);
}
log.info(`running: ${services.join(', ')}`);

for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit(0));
