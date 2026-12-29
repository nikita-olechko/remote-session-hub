import { api } from '../api.js';
import { el, toast } from '../dom.js';
import { relative } from '../time.js';

/** Edits to approval texts, kept across the page's periodic redraws. */
const drafts = new Map();

/** One approval request: the exact action (editable to narrow it) and who asked. */
function approvalCard(item, onChange) {
  const action = el('textarea', { class: 'field approval-action', rows: 3, 'aria-label': 'What the approval covers', 'data-approval': item.id });
  action.value = drafts.get(item.id) ?? item.action;
  action.addEventListener('input', () => drafts.set(item.id, action.value));
  const decide = (approve) => async (event) => {
    const buttons = event.currentTarget.parentElement.querySelectorAll('button');
    buttons.forEach((b) => { b.disabled = true; });
    try {
      await api.decideApproval(item.id, approve, action.value);
      drafts.delete(item.id);
      toast(approve ? `Approved ${item.id}; the session is told` : `Rejected ${item.id}`);
      onChange();
    } catch (error) {
      toast(error.message);
      buttons.forEach((b) => { b.disabled = false; });
    }
  };
  return el('article', { class: 'card approval' },
    el('div', { class: 'card-head' },
      el('div', {},
        el('div', { class: 'card-title' }, `Approval ${item.id}`),
        el('div', { class: 'card-sub' }, [item.sessionName && `asked by “${item.sessionName}”`, item.project, item.machineName, item.taskId && `task ${item.taskId}`].filter(Boolean).join(' · '))),
      el('span', { class: 'card-sub' }, relative(item.createdAt))),
    action,
    el('div', { class: 'card-sub' }, 'Covers this action once, for 24 hours. Edit the text to narrow it before approving.'),
    el('div', { class: 'card-actions' },
      el('button', { class: 'small-button', onClick: decide(false) }, 'Reject'),
      el('button', { class: 'primary small-primary', onClick: decide(true) }, 'Approve')));
}

const decidedLine = (a) => el('li', {},
  el('span', { class: `pill approval-${a.status}` }, a.status), ' ',
  el('span', {}, `${a.id} ${a.action}`), ' ',
  el('span', { class: 'todo-note-time' }, relative(a.usedAt || a.decidedAt || a.createdAt)));

/** The approval text box that has focus, with its caret, so a redraw can put it back. */
export function focusedApproval() {
  const node = document.activeElement;
  return node?.dataset?.approval ? { id: node.dataset.approval, start: node.selectionStart, end: node.selectionEnd } : null;
}

export function restoreApprovalFocus(saved, root) {
  const node = saved && root.querySelector(`textarea[data-approval="${saved.id}"]`);
  if (!node) return;
  node.focus();
  node.setSelectionRange(saved.start, saved.end);
}

/** Pending approvals first, then the last few decisions. */
export function renderApprovals(items, onChange) {
  const pending = items.filter((a) => a.status === 'pending');
  const recent = items.filter((a) => a.status !== 'pending').slice(0, 5);
  if (!pending.length && !recent.length) return null;
  return el('section', { class: 'approvals' },
    el('h2', { class: 'column-title' }, 'Approvals', el('span', { class: 'count' }, String(pending.length))),
    pending.length ? el('div', { class: 'stack' }, pending.map((a) => approvalCard(a, onChange))) : el('div', { class: 'card-sub' }, 'Nothing waiting for your approval.'),
    recent.length ? el('ul', { class: 'todo-notes approval-recent' }, recent.map(decidedLine)) : null);
}
