import { randomSecret } from '../../hub/auth/password.js';
import { loadConfig, saveConfig } from '../../shared/config.js';
import { asList } from '../args.js';

export default function addRelay({ positional, flags }) {
  const [name] = positional;
  const projects = asList(flags.project).filter((p) => typeof p === 'string');
  if (!name || !projects.length) throw new Error('Usage: add-relay <name> --project <project name> [--project ...]');
  const config = loadConfig();
  const token = randomSecret();
  config.hub.relays = [...(config.hub.relays || []).filter((r) => r.name !== name), { name, token, projects }];
  saveConfig(config);
  console.log(`Relay "${name}" can reach: ${projects.join(', ')}\nToken: ${token}\nRestart the connector for it to take effect.`);
}
