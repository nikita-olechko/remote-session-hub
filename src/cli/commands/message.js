import { agentRequest } from '../../agent/hub/request.js';
import { check, confirmDelivery, describePing, handoffHeader } from '../handoff/delivery.js';

/**
 * Hands a message to a project's session: pings it first, types it in, or starts a support session
 * when none can take it, then waits until the receiving transcript shows it arrived. The hub holds
 * it when the machine is offline.
 */
export default async function message({ positional, flags }) {
  const [project, text] = positional;
  if (!project || !text) throw new Error('Usage: message <project> "<text>" [--new] [--machine <name>] [--wait <seconds>]');
  const machine = typeof flags.machine === 'string' ? flags.machine : null;
  const header = handoffHeader();

  const before = await check(project, null, machine);
  console.log(describePing(before));

  const sent = await agentRequest('/api/agent/message', {
    project,
    machine,
    ref: header.ref,
    from: header.machineName,
    message: `${header.line}\n\n${text}`,
    label: header.label,
    mainSession: header.main,
    fallback: true,
    newSession: flags.new === true,
  });
  console.log(sent.message || 'Sent.');
  await confirmDelivery({ project, machine, ref: header.ref, before, sent, waitSeconds: flags.wait });
}
