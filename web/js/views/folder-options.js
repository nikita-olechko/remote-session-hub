import { el } from '../dom.js';
import { relative } from '../time.js';

function checkbox(label, checked, onChange) {
  const input = el('input', { type: 'checkbox', checked, onChange: () => onChange(input.checked) });
  return { input, row: el('label', { class: 'check' }, input, el('span', {}, label)) };
}

/**
 * Options for a folder that is in use when the prompt is sent: close what holds it, and resume its
 * latest chat so the prompt carries over that context. `sessions` are the project's active sessions now.
 */
export function folderOptions(sessions, state) {
  const inUse = sessions.length > 0;
  const carry = checkbox('Carry over the context from that chat (resume it with this prompt)', state.carryContext, (value) => { state.carryContext = value; });
  const close = checkbox(inUse ? 'Close it when the prompt is sent' : 'If the folder is in use then, close it first', state.closeExisting, (value) => {
    state.closeExisting = value;
    carry.input.disabled = !value;
    if (!value) carry.input.checked = state.carryContext = false;
  });
  carry.input.disabled = !state.closeExisting;

  const describe = (s) => [s.name || 'Session', s.status, s.updatedAt && `active ${relative(s.updatedAt)}`].filter(Boolean).join(' · ');
  return el('div', { class: `folder-options${inUse ? ' in-use' : ''}` },
    inUse && el('div', { class: 'folder-warning' },
      el('strong', {}, 'This folder is in use'),
      sessions.map((s) => el('div', { class: 'card-sub' }, describe(s)))),
    close.row,
    carry.row);
}
