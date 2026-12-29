import { machineId } from '../../agent/projects/identity.js';
import { hashMachineKey, newMachineKey } from '../../hub/auth/machine-approval.js';
import { loadConfig, saveConfig } from '../../shared/config.js';
import { otpauthUri, randomBase32Secret } from '../../shared/totp.js';

/** Turns on authenticator codes for new machines; the local agent is approved directly. */
export default function initMfa() {
  const config = loadConfig();
  if (!config.hub.enabled) throw new Error('Hub is not initialised on this machine; run: npm run cli -- init-hub');
  const created = !config.hub.totpSecret;
  if (created) config.hub.totpSecret = randomBase32Secret();

  if (config.agent.enabled) {
    const id = machineId(config.agent.machineName);
    if (!config.agent.machineKey || !config.hub.approvedMachines.includes(id)) {
      const key = newMachineKey();
      config.agent.machineKey = key;
      config.hub.approvedMachines = [...new Set([...config.hub.approvedMachines, id])];
      config.hub.machineKeys = { ...config.hub.machineKeys, [id]: hashMachineKey(key) };
    }
  }
  saveConfig(config);

  console.log(created ? 'MFA enabled for new machines.' : 'MFA is already enabled; showing the existing secret.');
  console.log(`Authenticator URI: ${otpauthUri(config.hub.totpSecret, { issuer: 'remote-session-hub', account: config.tunnel.hostname || 'hub' })}`);
  console.log(`Secret (manual entry): ${config.hub.totpSecret}`);
  console.log(`Approved machines: ${config.hub.approvedMachines.join(', ') || '(none)'}`);
  console.log('Restart the connector. Other machines then run init-agent --totp <current code> once.');
}
