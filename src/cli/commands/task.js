import { createCatalog } from '../../agent/projects/catalog.js';
import { currentSession } from '../../agent/sessions/current.js';
import { projectDirOf } from '../../agent/support/role.js';
import { taskCommand } from '../../agent/context/tasks.js';
import { loadConfig } from '../../shared/config.js';
import { agentRequest } from '../../agent/hub/request.js';
import { check, confirmDelivery, describePing, handoffHeader } from '../handoff/delivery.js';

const USAGE = [
  'Usage: task add "<2-5 words>" | note <id> "<progress>" | done <id> ["<summary>"] | fail <id> "<why>" | delete <id> ["<why>"]',
  '  | wait <id> "<what it waits on>" | block <id> --on <other id> | open <id> | pick <id> | show <id> | list [--all]',
  '  | handoff <project> "<message>" [--for <your task id>] [--title "<2-5 words>"] [--machine <name>] [--new] [--wait <s>]',
].join('\n');

const line = (t) => `${t.id}  ${t.text}${t.status && t.status !== 'open' ? `  [${t.status}${t.waitingOn ? `: ${t.waitingOn}` : ''}${t.blockedOn ? ` on ${t.blockedOn}` : ''}]` : ''}${t.sessionName ? `  (${t.sessionName})` : ''}`;

function currentProject() {
  const session = currentSession();
  const cwd = projectDirOf(session?.cwd || process.cwd());
  const catalog = createCatalog(loadConfig().agent.roots);
  catalog.refresh();
  return { session, cwd, project: catalog.findByPath(cwd) };
}

const sessionFields = () => {
  const session = currentSession();
  return { sessionId: session?.sessionId || null, sessionName: session?.name || null };
};

async function add(text) {
  if (!text) throw new Error(USAGE);
  const { session, cwd, project } = currentProject();
  const { item } = await agentRequest('/api/agent/todos/add', {
    text,
    sessionId: session?.sessionId || null,
    sessionName: session?.name || null,
    projectId: project?.id || null,
    projectName: project?.name || null,
    cwd,
  });
  console.log(`Logged task ${item.id}: ${item.text}`);
}

async function note(id, text) {
  if (!id || !text) throw new Error(USAGE);
  const { item } = await agentRequest('/api/agent/todos/note', { id, note: text, ...sessionFields() });
  console.log(`Noted on ${item.id}: ${item.text}`);
}

async function done(id, summary) {
  if (!id) throw new Error(USAGE);
  const { item } = await agentRequest('/api/agent/todos/done', { id, note: summary || null, ...sessionFields() });
  console.log(`Done: ${item.text}`);
}

async function remove(id, why) {
  if (!id) throw new Error(USAGE);
  const { item } = await agentRequest('/api/agent/todos/delete', { id, note: why || null, ...sessionFields() });
  console.log(`Deleted: ${item.text}`);
}

async function fail(id, why) {
  if (!id || !why) throw new Error(USAGE);
  const { item } = await agentRequest('/api/agent/todos/fail', { id, note: why, ...sessionFields() });
  console.log(`Failed: ${item.text}. Tasks blocked on it are told.`);
}

async function wait(id, waitingOn) {
  if (!id || !waitingOn) throw new Error(USAGE);
  const { item } = await agentRequest('/api/agent/todos/wait', { id, waitingOn, ...sessionFields() });
  console.log(`Waiting: ${line(item)}`);
}

async function block(id, on) {
  if (!id || typeof on !== 'string') throw new Error(USAGE);
  const { item } = await agentRequest('/api/agent/todos/block', { id, on, ...sessionFields() });
  console.log(`Blocked: ${line(item)}. The hub wakes this session when ${on} closes.`);
}

async function reopen(id) {
  if (!id) throw new Error(USAGE);
  const { item } = await agentRequest('/api/agent/todos/open', { id, ...sessionFields() });
  console.log(`Open: ${item.text}`);
}

async function pick(id) {
  if (!id) throw new Error(USAGE);
  const { cwd, project } = currentProject();
  const { item } = await agentRequest('/api/agent/todos/pick', { id, ...sessionFields(), cwd, projectId: project?.id || null });
  console.log(`Picked up ${item.id}: ${item.text}`);
  printNotes(item);
}

async function show(id) {
  if (!id) throw new Error(USAGE);
  const { item, waiters } = await agentRequest('/api/agent/todos/show', { id });
  console.log(`${line(item)}  [${item.status}]${item.cwd ? `\n${item.cwd}` : ''}`);
  if (item.parentId) console.log(`Handed off by task ${item.parentId}`);
  if (waiters?.length) console.log(`Blocked on this: ${waiters.join(', ')}`);
  printNotes(item);
}

function printNotes(item) {
  const notes = item.notes || [];
  console.log(notes.length ? notes.map((n) => `- ${n.at.slice(0, 16).replace('T', ' ')}  ${n.text}`).join('\n') : 'No progress notes yet');
}

async function list(all) {
  const { items } = await agentRequest('/api/agent/todos/list', { all, sessionId: currentSession()?.sessionId || null });
  console.log(items.length ? items.map(line).join('\n') : 'No open tasks');
}

/** Hands work to another project as a task of its own; with --for, this session's task waits on it. */
async function handoff(project, text, flags) {
  if (!project || !text) throw new Error(USAGE);
  const machine = typeof flags.machine === 'string' ? flags.machine : null;
  const header = handoffHeader();
  const before = await check(project, null, machine);
  console.log(describePing(before));
  const sent = await agentRequest('/api/agent/todos/handoff', {
    project,
    machine,
    ref: header.ref,
    from: header.machineName,
    message: `${header.line}\n\n${text}`,
    text: typeof flags.title === 'string' ? flags.title : null,
    parentId: typeof flags.for === 'string' ? flags.for : null,
    label: header.label,
    mainSession: header.main,
    newSession: flags.new === true,
    cli: taskCommand(),
    ...sessionFields(),
  });
  console.log(`${sent.message || 'Sent.'}\nTask ${sent.task.id} in ${sent.task.projectName} on ${sent.machine}${flags.for ? `; your task ${flags.for} is blocked on it and is woken when it closes` : ''}.`);
  await confirmDelivery({ project, machine, ref: header.ref, before, sent, waitSeconds: flags.wait });
}

export default async function task({ positional, flags }) {
  const [action, ...rest] = positional;
  const tail = (from) => rest.slice(from).join(' ').trim();
  if (action === 'add') return add(tail(0));
  if (action === 'note') return note(rest[0], tail(1));
  if (action === 'done') return done(rest[0], tail(1));
  if (action === 'fail') return fail(rest[0], tail(1));
  if (action === 'delete') return remove(rest[0], tail(1));
  if (action === 'wait') return wait(rest[0], tail(1));
  if (action === 'block') return block(rest[0], flags.on);
  if (action === 'open') return reopen(rest[0]);
  if (action === 'pick') return pick(rest[0]);
  if (action === 'show') return show(rest[0]);
  if (action === 'list') return list(flags.all === true);
  if (action === 'handoff') return handoff(rest[0], tail(1), flags);
  throw new Error(USAGE);
}
