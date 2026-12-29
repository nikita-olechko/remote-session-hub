import path from 'node:path';
import { agentRequest } from '../../agent/hub/request.js';
import { newHandoffRef } from '../../agent/relay/receipt.js';
import { currentSession } from '../../agent/sessions/current.js';
import { mainSessionOf } from '../../agent/support/role.js';
import { loadConfig } from '../../shared/config.js';
import { describeReceipt, describeSession } from './handoff-format.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const OLD_AGENT = /Unknown command relay-check/;

/** A session check, or null when the target machine runs a connector too old to answer one. */
async function check(project, ref) {
  try {
    return await agentRequest('/api/agent/session-check', { project, ref });
  } catch (error) {
    if (OLD_AGENT.test(error.message)) return null;
    throw error;
  }
}

/**
 * Hands a message to a project's session: pings it first, types it in, or starts a support session
 * when none can take it, then waits until the receiving transcript shows it arrived.
 */
export default async function message({ positional, flags }) {
  const [project, text] = positional;
  if (!project || !text) throw new Error('Usage: message <project> "<text>" [--new] [--wait <seconds>]');
  const { machineName } = loadConfig().agent;
  const current = currentSession();
  const from = current?.name || 'a connector session';
  const replyTo = current?.cwd ? path.basename(current.cwd) : null;
  const ref = newHandoffRef();

  const before = await check(project);
  console.log(before ? `Ping: ${describeSession(before)}` : 'Ping: that machine runs an older connector that cannot be pinged; it needs a git pull and restart.');

  const body = await agentRequest('/api/agent/message', {
    project,
    from: machineName,
    message: `[Hand-off ${ref} from "${from}" on ${machineName}; report back to "${mainSessionOf(current?.name) || from}" by name with SendMessage${replyTo ? `, or if it is not listed, with: message ${replyTo} "<result>"` : ''}]\n\n${text}`,
    label: `support session - ${machineName} ${from}`,
    mainSession: mainSessionOf(current?.name),
    fallback: true,
    newSession: flags.new === true,
  });
  console.log(body.message || 'Sent.');

  if (!before) {
    console.log(`Delivery cannot be confirmed on that machine (ref ${ref}). Ask the receiving session to report back.`);
    return;
  }
  const waitMs = (Number(flags.wait) >= 0 ? Number(flags.wait) : 90) * 1000;
  const deadline = Date.now() + waitMs;
  let receipt = null;
  while (!receipt && Date.now() < deadline) {
    await sleep(5000);
    receipt = (await check(project, ref))?.receipt;
  }
  console.log(describeReceipt(ref, receipt));
  if (!receipt) console.log(`It may be queued behind the session's current work. Check later with: ping ${project} --ref ${ref}`);
}
