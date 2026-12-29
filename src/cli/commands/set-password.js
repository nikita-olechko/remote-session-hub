import { hashPassword } from '../../hub/auth/password.js';
import { loadConfig, saveConfig } from '../../shared/config.js';

export default function setPassword({ positional }) {
  const [password] = positional;
  if (!password || password.length < 8) throw new Error('Usage: set-password <password> (at least 8 characters)');
  const config = loadConfig();
  config.hub.passwordHash = hashPassword(password);
  saveConfig(config);
  console.log('Password updated. Restart the connector for it to take effect.');
}
