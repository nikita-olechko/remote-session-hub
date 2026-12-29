import { hashPassword } from '../../hub/auth/password.js';
import { guestHashes, normalizeGuestPassword } from '../../hub/guest/session.js';
import { loadConfig, saveConfig } from '../../shared/config.js';

export default function setGuestPassword({ positional, flags }) {
  const password = normalizeGuestPassword(positional[0]);
  if (!password && !flags.off) throw new Error('Usage: set-guest-password <password> [--add], or --off to remove them all');
  const config = loadConfig();
  const kept = flags.add ? guestHashes(config.hub) : [];
  config.hub.guestPasswordHash = flags.off ? null : [...kept, hashPassword(password)];
  saveConfig(config);
  console.log('Guest password updated. Restart the connector for it to take effect.');
}
