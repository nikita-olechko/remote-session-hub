import { hashPassword, randomSecret } from '../../hub/auth/password.js';
import { loadConfig, saveConfig } from '../../shared/config.js';

export default function initHub({ flags }) {
  const config = loadConfig();
  const password = typeof flags.password === 'string' ? flags.password : randomSecret(12);
  config.hub = {
    ...config.hub,
    enabled: true,
    port: Number(flags.port || config.hub.port),
    passwordHash: hashPassword(password),
    sessionSecret: config.hub.sessionSecret || randomSecret(),
    agentToken: config.hub.agentToken || randomSecret(),
  };
  saveConfig(config);
  console.log(`Hub enabled on port ${config.hub.port}.`);
  if (typeof flags.password !== 'string') console.log(`Web password: ${password}`);
  console.log(`Agent token:  ${config.hub.agentToken}`);
}
