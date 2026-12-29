import { el } from '../dom.js';
import { formatWhen, relative } from '../time.js';
import { openScheduleSheet } from './schedule-sheet.js';

const STATUS_LABELS = { scheduled: 'Scheduled', starting: 'Starting', sent: 'Sent', failed: 'Failed' };
const EDITABLE = new Set(['scheduled', 'failed']);

function taskTarget(task, machines) {
  const sessions = (machines.find((m) => m.id === task.machineId)?.sessions || []).filter((s) => s.projectId === task.projectId);
  return { machineId: task.machineId, machineName: task.machineName, projectId: task.projectId, projectName: task.projectName, sessions };
}

const imageFlag = (task) => task.attachments?.length && `${task.attachments.length} image${task.attachments.length > 1 ? 's' : ''}`;

function taskFlags(task) {
  if (task.kind === 'message') return [`message to ${task.sessionName || 'a running session'}`, imageFlag(task)].filter(Boolean);
  return [
    imageFlag(task),
    task.effort ? `${task.effort} effort` : 'default effort',
    task.closeExisting && (task.carryContext ? 'closes folder, carries context' : 'closes folder'),
  ].filter(Boolean);
}

function taskCard(task, { onChange, expanded, machines }) {
  const prompt = el('div', {
    class: `task-prompt${expanded.has(task.id) ? ' expanded' : ''}`,
    title: 'Show the whole prompt',
    onClick: () => {
      if (!expanded.delete(task.id)) expanded.add(task.id);
      prompt.classList.toggle('expanded', expanded.has(task.id));
    },
  }, el('div', { class: 'task-prompt-text' }, task.prompt));
  const edit = EDITABLE.has(task.status)
    ? el('button', { class: 'small-button', onClick: () => openScheduleSheet({ ...taskTarget(task, machines), task, onSaved: onChange }) }, 'Edit')
    : el('button', { class: 'small-button', onClick: () => openScheduleSheet({ ...taskTarget(task, machines), draft: task, onSaved: onChange }) }, 'Schedule again');
  const message = task.note || task.result?.message;

  return el('article', { class: 'card task' },
    el('div', { class: 'card-head' },
      el('div', {},
        el('div', { class: 'card-title' }, task.projectName),
        el('div', { class: 'card-sub' }, [task.kind === 'message' ? task.sessionName : task.label, task.machineName].filter(Boolean).join(' · '))),
      el('span', { class: `pill status-${task.status}` }, STATUS_LABELS[task.status] || task.status)),
    el('div', { class: 'task-when' },
      task.asap && el('span', { class: 'pill status-scheduled' }, 'ASAP'),
      el('strong', {}, `${task.asap && EDITABLE.has(task.status) ? 'Est. ' : ''}${formatWhen(task.runAt)}`),
      el('span', {}, ` · ${relative(task.runAt)}`)),
    el('div', { class: 'task-flags' }, taskFlags(task).map((flag) => el('span', { class: 'pill muted' }, flag))),
    prompt,
    message && el('div', { class: `task-message${task.status === 'failed' ? ' failed' : ''}` }, message),
    el('div', { class: 'card-actions' }, edit));
}

function scheduledColumn(tasks, options) {
  const upcoming = tasks.filter((t) => EDITABLE.has(t.status) || t.status === 'starting');
  const finished = tasks.filter((t) => !upcoming.includes(t)).sort((a, b) => b.runAt.localeCompare(a.runAt));
  return el('section', { class: 'column' },
    el('h2', { class: 'column-title' }, 'Scheduled', el('span', { class: 'count' }, String(upcoming.length))),
    upcoming.length ? upcoming.map((t) => taskCard(t, options))
      : el('div', { class: 'empty small' }, el('strong', {}, 'Nothing scheduled'),
        'Open a project and choose “Schedule a prompt”, or schedule a message to an active session.'),
    finished.length ? [el('h3', { class: 'group-title' }, 'Sent'), finished.map((t) => taskCard(t, options))] : null);
}

function sessionRow(session, machine, onChange) {
  const status = session.status || 'unknown';
  const schedule = () => openScheduleSheet({
    machineId: machine.id,
    machineName: machine.name,
    projectId: session.projectId,
    projectName: session.projectName || session.name || 'Session',
    messageTo: { id: session.id, name: session.name },
    onSaved: onChange,
  });
  return el('div', { class: 'card session' },
    el('span', { class: `dot status-${status}`, title: status }),
    el('div', { class: 'session-main' },
      el('div', { class: 'card-title' }, session.projectName || session.name || 'Session'),
      el('div', { class: 'card-sub' }, [session.name, machine.name].filter(Boolean).join(' · ')),
      el('div', { class: 'card-sub' }, `${status}${session.updatedAt ? ` · last activity ${relative(session.updatedAt)}` : ''}`),
      el('div', { class: 'session-actions' },
        session.canMessage
          ? el('button', { class: 'small-button', onClick: schedule }, 'Schedule message')
          : el('span', { class: 'card-sub', title: 'Sessions a Remote Control server started have no terminal to type into' }, 'No terminal for messages'),
        session.url && el('a', { class: 'small-button', href: session.url, target: '_blank', rel: 'noopener' }, 'Open ›'))));
}

function sessionsColumn(machines, onChange) {
  const rows = machines.flatMap((m) => (m.sessions || []).map((s) => ({ s, m })));
  const busyFirst = (a, b) => Number(b.s.status === 'busy') - Number(a.s.status === 'busy');
  return el('section', { class: 'column' },
    el('h2', { class: 'column-title' }, 'Active sessions', el('span', { class: 'count' }, String(rows.length))),
    rows.length ? el('div', { class: 'stack' }, rows.sort(busyFirst).map(({ s, m }) => sessionRow(s, m, onChange)))
      : el('div', { class: 'empty small' }, el('strong', {}, 'No active sessions'), 'Sessions running on your machines show up here.'));
}

export function createDashboardView(root, { onChange }) {
  const expanded = new Set();
  return {
    update({ machines, tasks }) {
      root.replaceChildren(el('div', { class: 'dashboard' }, scheduledColumn(tasks, { onChange, expanded, machines }), sessionsColumn(machines, onChange)));
    },
  };
}
