import { agentRequest } from '../../agent/hub/request.js';
import { describeReceipt, describeSession } from './handoff-format.js';

/** Shows whether a project's session is running and able to take a message, and whether a hand-off arrived. */
export default async function ping({ positional, flags }) {
  const [project] = positional;
  if (!project) throw new Error('Usage: ping <project> [--ref <hand-off ref>]');
  const ref = typeof flags.ref === 'string' ? flags.ref : null;
  const body = await agentRequest('/api/agent/session-check', { project, ref });
  console.log(describeSession(body));
  if (ref) console.log(describeReceipt(ref, body.receipt));
}
