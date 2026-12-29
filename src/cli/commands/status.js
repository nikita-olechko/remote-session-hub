import { createCatalog } from '../../agent/projects/catalog.js';
import { loadConfig } from '../../shared/config.js';
import { paths } from '../../shared/paths.js';
import { describeResets } from './scheduler.js';

export default function status() {
  const { hub, agent, tunnel, scheduler } = loadConfig();
  console.log(`Config: ${paths.config}`);
  console.log(`Hub:    ${hub.enabled ? `on, port ${hub.port}` : 'off'}`);
  console.log(`Tunnel: ${tunnel.enabled ? `on, https://${tunnel.hostname}` : 'off'}`);
  console.log(`Agent:  ${agent.enabled ? `on, "${agent.machineName}" -> ${agent.hubUrl}` : 'off'}`);
  console.log(`Scheduler: ${scheduler.enabled ? `on, next window 2 min after each reset${describeResets(scheduler)}, with ${scheduler.model || 'default model'}` : 'off'}`);
  if (!agent.enabled) return;

  const catalog = createCatalog(agent.roots);
  catalog.refresh();
  console.log('\nProjects (* = curated context):');
  for (const p of catalog.publicList()) {
    console.log(`  ${p.curated ? '*' : ' '} ${p.relativePath.padEnd(40)} ${p.summary.slice(0, 70)}`);
  }
}
