import { agentRequest } from '../../agent/hub/request.js';
import { currentSession } from '../../agent/sessions/current.js';

const USAGE = 'Usage: approval request "<exact command and what it affects>" [--project <name>] [--task <id>] [--doer "<session name>"] | check <id> | use <id> | list';

const describe = (a) => `${a.id}  [${a.status}]  ${a.action}${a.project ? `  (${a.project})` : ''}${a.expiresAt && a.status === 'granted' ? `  until ${a.expiresAt.slice(0, 16).replace('T', ' ')} UTC` : ''}`;

const session = () => {
  const s = currentSession();
  return { sessionId: s?.sessionId || null, sessionName: s?.name || null };
};

async function request(action, flags) {
  if (!action) throw new Error(USAGE);
  const { item } = await agentRequest('/api/agent/approvals/request', {
    action,
    project: typeof flags.project === 'string' ? flags.project : null,
    taskId: typeof flags.task === 'string' ? flags.task : null,
    doer: typeof flags.doer === 'string' ? flags.doer : null,
    ...session(),
  });
  console.log(`Requested approval ${item.id}: ${item.action}`);
  console.log('The user grants it on the Tasks page. Tell them in one line (and with PushNotification if you have it), then end your turn or carry on with work that does not depend on it: the hub types the decision in here when it is made.');
  if (item.taskId) console.log(`Task ${item.taskId} is marked waiting on it.`);
}

async function checkApproval(id) {
  if (!id) throw new Error(USAGE);
  const { item, valid } = await agentRequest('/api/agent/approvals/check', { id, ...session() });
  console.log(describe(item));
  console.log(valid ? 'Valid: act only within the text above, then run `approval use` with this id.' : `Not valid (${item.status}): do not act on it.`);
  if (!valid) process.exitCode = 2;
}

async function use(id) {
  if (!id) throw new Error(USAGE);
  const { item } = await agentRequest('/api/agent/approvals/use', { id, ...session() });
  console.log(`Used: ${describe(item)}`);
}

async function list() {
  const { items } = await agentRequest('/api/agent/approvals/list', {});
  console.log(items.length ? items.map(describe).join('\n') : 'No pending or granted approvals');
}

/** Approvals the user grants on the Tasks page: sessions request, check and use them; only the user grants. */
export default async function approval({ positional, flags }) {
  const [action, ...rest] = positional;
  if (action === 'request') return request(rest.join(' ').trim(), flags);
  if (action === 'check') return checkApproval(rest[0]);
  if (action === 'use') return use(rest[0]);
  if (action === 'list') return list();
  throw new Error(USAGE);
}
