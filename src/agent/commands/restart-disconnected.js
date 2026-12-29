import { restartDisconnected as restart } from '../sessions/restart.js';

/** Restarts this machine's disconnected connector sessions. */
export async function restartDisconnected(command, { catalog, config }) {
  const sessions = await restart(catalog, config);
  const count = sessions.filter((s) => s.ok).length;
  return { ok: true, sessions, message: count ? `Reconnected ${count} session${count === 1 ? '' : 's'}` : 'No disconnected sessions' };
}
