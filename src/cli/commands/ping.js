import { describeReceipt } from './handoff-format.js';
import { check, describePing } from '../handoff/delivery.js';
import { describeMachine } from './projects.js';

/** Shows whether a project's session is running and able to take a message, and whether a hand-off arrived. */
export default async function ping({ positional, flags }) {
  const [project] = positional;
  if (!project) throw new Error('Usage: ping <project> [--ref <hand-off ref>] [--machine <name>]');
  const ref = typeof flags.ref === 'string' ? flags.ref : null;
  const body = await check(project, ref, typeof flags.machine === 'string' ? flags.machine : null);
  console.log(describePing(body).replace(/^Ping: /, ''));
  if (!body.old && !body.offline) console.log(`Machine: ${describeMachine(body, body.hubVersion)}`);
  if (ref && !body.old && !body.offline) console.log(describeReceipt(ref, body.receipt));
}
