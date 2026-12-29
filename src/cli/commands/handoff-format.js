/** One line describing a project's session, as `ping` and `message` print it. */
export function describeSession({ running, session, machine }) {
  if (!running || !session) return `No session is running in that project on ${machine}.`;
  const state = session.waitingFor ? `waiting for an answer (${session.waitingFor})` : session.status || 'unknown';
  return `"${session.name || 'unnamed'}" on ${machine} is ${state}${session.canMessage ? '' : '; it has no terminal to type into'}.`;
}

/** One line on whether a hand-off arrived. */
export function describeReceipt(ref, receipt) {
  if (!receipt) return `Hand-off ${ref} has not reached a session yet.`;
  return `Hand-off ${ref} was received${receipt.replied ? ' and answered' : ', no answer yet'} (session ${receipt.sessionId}).`;
}
