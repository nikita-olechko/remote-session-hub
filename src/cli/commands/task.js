import { createCatalog } from '../../agent/projects/catalog.js';
import { currentSession } from '../../agent/sessions/current.js';
import { loadConfig } from '../../shared/config.js';
import { agentRequest } from '../../agent/hub/request.js';

const USAGE = 'Usage: task add "<2-5 words>" | task note <id> "<progress>" | task done <id> ["<summary>"] | task pick <id> | task show <id> | task list [--all]';

const line = (t) => `${t.id}  ${t.text}${t.sessionName ? `  (${t.sessionName})` : ''}`;

async function add(text) {
  if (!text) throw new Error(USAGE);
  const session = currentSession();
  const cwd = session?.cwd || process.cwd();
  const catalog = createCatalog(loadConfig().agent.roots);
  catalog.refresh();
  const project = catalog.findByPath(cwd);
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

const sessionFields = () => {
  const session = currentSession();
  return { sessionId: session?.sessionId || null, sessionName: session?.name || null };
};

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

async function pick(id) {
  if (!id) throw new Error(USAGE);
  const { item } = await agentRequest('/api/agent/todos/pick', { id, ...sessionFields() });
  console.log(`Picked up ${item.id}: ${item.text}`);
  printNotes(item);
}

async function show(id) {
  if (!id) throw new Error(USAGE);
  const { item } = await agentRequest('/api/agent/todos/show', { id });
  console.log(`${line(item)}  [${item.status}]${item.cwd ? `\n${item.cwd}` : ''}`);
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

export default async function task({ positional, flags }) {
  const [action, ...rest] = positional;
  if (action === 'add') return add(rest.join(' ').trim());
  if (action === 'note') return note(rest[0], rest.slice(1).join(' ').trim());
  if (action === 'done') return done(rest[0], rest.slice(1).join(' ').trim());
  if (action === 'pick') return pick(rest[0]);
  if (action === 'show') return show(rest[0]);
  if (action === 'list') return list(flags.all === true);
  throw new Error(USAGE);
}
