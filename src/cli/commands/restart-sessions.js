import { createCatalog } from '../../agent/projects/catalog.js';
import { restartDisconnected } from '../../agent/sessions/restart.js';
import { loadConfig } from '../../shared/config.js';

export default async function restartSessions() {
  const { agent } = loadConfig();
  if (!agent.enabled) throw new Error('Agent is not initialised; run: npm run cli -- init-agent');
  const results = await restartDisconnected(createCatalog(agent.roots), agent);
  if (!results.length) console.log('No disconnected sessions');
  for (const r of results) console.log(`${r.ok ? 'ok  ' : 'skip'} ${r.message}`);
}
