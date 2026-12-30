import { api } from '../api.js';
import { el, noticeBox, toast } from '../dom.js';
import { relative } from '../time.js';
import { openScheduleSheet } from './schedule-sheet.js';
import { focusedApproval, renderApprovals, restoreApprovalFocus } from './approvals.js';
import { renderAutonomyBar } from './autonomy-bar.js';

const CLOSED = ['done', 'failed'];
const isClosed = (item) => CLOSED.includes(item.status);

/** The waiting, blocked or failed state of a task, as a pill; null when it is simply open or done. */
function statePill(item) {
  if (item.status === 'waiting') return el('span', { class: 'pill status-waiting', title: item.waitingOn || '' }, `Waiting on ${item.waitingOn || 'you'}`);
  if (item.status === 'blocked') return el('span', { class: 'pill status-blocked' }, `Blocked on task ${item.blockedOn}`);
  if (item.status === 'failed') return el('span', { class: 'pill status-failed' }, 'Failed');
  return null;
}

/** The machine, project and running session a task belongs to, as far as they still exist. */
function locate(item, machines) {
  const machine = machines.find((m) => m.id === item.machineId) || null;
  const sessions = machine?.sessions || [];
  const session = sessions.find((s) => item.sessionId && s.id === item.sessionId)
    || sessions.find((s) => item.sessionName && s.name === item.sessionName && s.projectId === item.projectId) || null;
  const project = machine?.projects.find((p) => p.id === item.projectId) || null;
  return { machine, session, project };
}

function sessionHeading(session, machine) {
  return el('div', { class: 'result' },
    el('strong', {}, `Open in session “${session.name || session.id}”`),
    el('div', { class: 'card-sub' }, [machine.name, session.status, session.updatedAt && `last activity ${relative(session.updatedAt)}`].filter(Boolean).join(' · ')),
    session.url && el('a', { href: session.url, target: '_blank', rel: 'noopener' }, 'Open it in Claude Code →'));
}

function messageSession(item, { machine, session, project }, onChange) {
  return openScheduleSheet({
    machineId: machine.id,
    machineName: machine.name,
    projectId: item.projectId,
    projectName: item.projectName || project?.name || 'Session',
    messageTo: { id: session.id, name: session.name },
    draft: { asap: true },
    heading: sessionHeading(session, machine),
    onSaved: onChange,
  });
}

function where(item, { machine, session }) {
  if (item.sampleWhere) return item.sampleWhere;
  if (session) return `${session.canMessage ? 'Running' : 'Running (no terminal)'} in “${session.name || 'a session'}”`;
  if (machine && !machine.online) return `${machine.name} is offline`;
  return item.sessionName ? `Session “${item.sessionName}” has ended` : 'No session';
}

const noteTime = (note) => relative(note.at);

function notesList(item, expanded) {
  const notes = item.notes || [];
  if (!notes.length) return null;
  const shown = expanded ? notes : notes.slice(-1);
  return el('ul', { class: `todo-notes${expanded ? ' expanded' : ''}` },
    shown.map((n) => el('li', {}, el('span', { class: 'todo-note-time' }, noteTime(n)), ' ', n.text)),
    !expanded && notes.length > 1 && el('li', { class: 'todo-more' }, `${notes.length - 1} earlier note${notes.length > 2 ? 's' : ''}, tap to show`));
}

/** Buttons that start a session for a task whose own session has ended. */
function resumeActions(item, { machine, session }, onChange) {
  if (isClosed(item) || session) return null;
  if (!machine) return el('div', { class: 'card-sub' }, 'Its machine is no longer registered');
  if (!machine.online) return null;
  if (!item.projectId && !item.cwd) return null;
  const start = (mode) => (event) => {
    event.stopPropagation();
    const buttons = event.currentTarget.parentElement.querySelectorAll('button');
    buttons.forEach((b) => { b.disabled = true; });
    api.resumeTodo(item.id, mode)
      .then((result) => { toast(result.message || 'Started'); onChange(); },
        (e) => toast(e.message))
      .finally(() => buttons.forEach((b) => { b.disabled = false; }));
  };
  return el('div', { class: 'todo-actions' },
    item.sessionId && el('button', { class: 'small-button', title: 'Reopen the earlier chat in a new session', onClick: start('resume') }, 'Resume chat'),
    el('button', { class: 'small-button', title: 'Start a fresh session with this task’s notes', onClick: start('new') }, 'New session'));
}

function todoCard(item, machines, onChange, expanded, onExpand) {
  const located = locate(item, machines);
  const done = isClosed(item);
  const toggle = (event) => {
    event.stopPropagation();
    api.setTodoStatus(item.id, done ? 'open' : 'done').then(onChange, (e) => toast(e.message));
  };
  const remove = (event) => {
    event.stopPropagation();
    api.deleteTodo(item.id).then(onChange, (e) => toast(e.message));
  };
  const canMessage = !done && located.session?.canMessage;
  const activate = () => (canMessage ? messageSession(item, located, onChange) : onExpand(item.id));
  return el('article', {
    class: `card todo${done ? ' done' : ''}`,
    role: 'button',
    tabindex: '0',
    title: canMessage ? 'Message this session' : 'Show progress notes',
    onClick: activate,
    onKeydown: (e) => e.target === e.currentTarget && e.key === 'Enter' && activate(),
  },
  el('button', { class: 'todo-check', 'aria-label': done ? 'Mark as open' : 'Mark as done', 'aria-pressed': String(done), onClick: toggle }),
  el('div', { class: 'todo-main' },
    el('div', { class: 'card-title' }, item.text),
    el('div', { class: 'card-sub' }, [item.projectName, item.machineName, item.parentId && `handed off by task ${item.parentId}`, `task ${item.id}`].filter(Boolean).join(' · ')),
    statePill(item),
    el('div', { class: 'card-sub' }, done ? `${item.status === 'failed' ? 'Failed' : 'Done'} ${relative(item.doneAt)}` : `${where(item, located)} · added ${relative(item.createdAt)}`),
    notesList(item, expanded),
    !done && located.session?.url && !canMessage && el('a', { href: located.session.url, target: '_blank', rel: 'noopener', onClick: (e) => e.stopPropagation() }, 'Open it in Claude Code →'),
    resumeActions(item, located, onChange)),
  done && el('button', { class: 'small-button', onClick: remove }, 'Remove'));
}

export function createTasksView(root, { onChange }) {
  const expanded = new Set();
  let last = { items: [], machines: [], extras: {} };
  const onExpand = (id) => {
    if (expanded.has(id)) expanded.delete(id);
    else expanded.add(id);
    view.update(last.items, last.machines, last.extras);
  };
  const card = (t, machines) => todoCard(t, machines, onChange, expanded.has(t.id), onExpand);

  const view = {
    update(items, machines, extras = {}) {
      last = { items, machines, extras };
      const open = items.filter((t) => !isClosed(t));
      const done = items.filter(isClosed).sort((a, b) => String(b.doneAt).localeCompare(String(a.doneAt)));
      const held = (extras.inbox || []).filter((m) => m.status === 'pending').length;
      const focus = focusedApproval();
      root.replaceChildren(el('div', { class: 'tasks' },
        extras.notice ? noticeBox(extras.notice) : '',
        renderAutonomyBar(extras.autonomy, held, onChange),
        renderApprovals(extras.approvals || [], onChange),
        el('h2', { class: 'column-title' }, 'Ongoing', el('span', { class: 'count' }, String(open.length))),
        open.length ? el('div', { class: 'stack' }, open.map((t) => card(t, machines)))
          : el('div', { class: 'empty small' }, el('strong', {}, 'No ongoing tasks'), 'Sessions log what they are working on here.'),
        done.length ? [el('h3', { class: 'group-title' }, 'Completed'), el('div', { class: 'stack' }, done.map((t) => card(t, machines)))] : null));
      restoreApprovalFocus(focus, root);
    },
  };
  return view;
}
