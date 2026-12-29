import { machineId } from '../projects/identity.js';
import { loadConfig } from '../../shared/config.js';

/** POSTs to the hub's agent API as this machine; throws with the hub's message on failure. */
export async function agentRequest(route, body, { timeoutMs = 15_000 } = {}) {
  const { agent } = loadConfig();
  if (!agent.enabled) throw new Error('Agent is not initialised; run: npm run cli -- init-agent');
  const res = await fetch(`${agent.hubUrl.replace(/\/+$/, '')}${route}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${agent.token}`,
      'X-Machine-Id': machineId(agent.machineName),
      ...(agent.machineKey && { 'X-Machine-Key': agent.machineKey }),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || `Hub responded ${res.status}`);
  return data;
}
