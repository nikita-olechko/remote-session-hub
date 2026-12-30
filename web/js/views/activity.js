import { api } from '../api.js';
import { el, noticeBox, toast } from '../dom.js';
import { relative } from '../time.js';

const LABELS = {
  message: 'Message sent', 'message-queued': 'Message held (machine offline)', 'message-refused': 'Message refused',
  handoff: 'Hand-off', 'handoff-queued': 'Hand-off held', 'handoff-refused': 'Hand-off refused', receipt: 'Arrival confirmed',
  'task-added': 'Task added', 'task-status': 'Task status', 'task-picked': 'Task picked up', 'task-resumed': 'Task resumed',
  'task-resume': 'Waiting task woken', 'task-orphan-resumed': 'Orphaned task resumed', 'task-orphan-failed': 'Orphaned task failed',
  'task-picked-notice': 'Previous owner told',
  'approval-requested': 'Approval requested', 'approval-granted': 'Approval granted', 'approval-rejected': 'Approval rejected',
  'approval-checked': 'Approval checked', 'approval-used': 'Approval used', 'approval-notice': 'Decision sent to session',
  'inbox-queued': 'Message held', 'inbox-sent': 'Message to session', 'inbox-delivered': 'Held message delivered', 'inbox-failed': 'Held message given up',
  'autonomy-paused': 'Paused all', 'autonomy-resumed': 'Resumed',
};

const DETAIL_KEYS = ['task', 'parent', 'approval', 'project', 'machine', 'sessionName', 'status', 'via', 'reason', 'action', 'text', 'ref', 'error'];

function entryRow(entry, onFilter) {
  const details = DETAIL_KEYS.filter((k) => entry[k] !== undefined).map((k) => {
    const value = String(entry[k]);
    const filterable = ['task', 'parent', 'approval', 'ref'].includes(k);
    return el('span', { class: 'activity-detail' }, `${k} `, filterable ? el('button', { class: 'link-button inline', onClick: () => onFilter(value) }, value) : value);
  });
  return el('li', { class: `activity-entry${entry.ok === false || /refused|failed/.test(entry.event) ? ' failed' : ''}` },
    el('div', {}, el('strong', {}, LABELS[entry.event] || entry.event), ' ', el('span', { class: 'todo-note-time' }, relative(entry.at))),
    el('div', { class: 'card-sub' }, details));
}

/** The hub's audit log: every hand-off, delivery, task change and approval, filterable by id. */
export function createActivityView(root) {
  let filter = '';
  const input = el('input', { class: 'field search', placeholder: 'Filter by task, approval or hand-off id', 'aria-label': 'Filter' });
  const list = el('ul', { class: 'activity-list' });
  const notice = el('div');
  const load = async () => {
    try {
      const { entries, notice: text } = await api.audit(filter);
      notice.replaceChildren(...(text ? [noticeBox(text)] : []));
      list.replaceChildren(...(entries.length ? entries.map((e) => entryRow(e, (v) => { input.value = v; filter = v; load(); }))
        : [el('li', { class: 'empty small' }, el('strong', {}, 'No activity yet'), 'Hand-offs, deliveries, task changes and approvals appear here.')]));
    } catch (error) {
      toast(error.message);
    }
  };
  input.addEventListener('input', () => {
    filter = input.value.trim();
    load();
  });
  root.replaceChildren(el('div', { class: 'activity' }, notice, input, list));
  return { update: load };
}
