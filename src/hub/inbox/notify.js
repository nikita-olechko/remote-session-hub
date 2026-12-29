/** The live session a name or id refers to, with its machine. */
export function findSession(registry, { sessionId, sessionName }) {
  for (const machine of registry.list()) {
    const session = (machine.sessions || []).find((s) => (sessionId && s.id === sessionId) || (!sessionId && sessionName && s.name === sessionName));
    if (session) return { machine, session };
  }
  return null;
}

/**
 * Queues a hub notice for a session: typed in when it can be, read by its hook otherwise, and with
 * `resumeTask`, the task reopened in a new session when the old one has ended.
 */
export function notifySession({ inbox, registry, audit }, { sessionId, sessionName, machineId, projectId, projectName, message, resumeTask, from = 'the hub', event }) {
  const live = findSession(registry, { sessionId, sessionName });
  const target = {
    sessionId: live?.session.id || sessionId || null,
    sessionName: live?.session.name || sessionName || null,
    machineId: live?.machine.id || machineId || null,
    projectId: live?.session.projectId || projectId || null,
    projectName: live?.session.projectName || projectName || null,
  };
  if (!target.sessionId && !(target.machineId && target.projectId)) return null;
  const item = inbox.add({ ...target, message, from, resumeTask });
  audit?.record(event || 'inbox-queued', { id: item.id, sessionName: target.sessionName, task: resumeTask });
  return item;
}
