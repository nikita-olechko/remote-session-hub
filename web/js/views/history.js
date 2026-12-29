import { api } from '../api.js';
import { el, toast } from '../dom.js';
import { relative } from '../time.js';

function historyCard(entry, { expanded, onChange }) {
  const prompt = el('div', {
    class: `task-prompt${expanded.has(entry.id) ? ' expanded' : ''}`,
    title: 'Show the whole prompt',
    onClick: () => {
      if (!expanded.delete(entry.id)) expanded.add(entry.id);
      prompt.classList.toggle('expanded', expanded.has(entry.id));
    },
  }, el('div', { class: 'task-prompt-text' }, entry.prompt));

  const reschedule = async () => {
    try {
      await api.rescheduleHistory(entry.id, { asap: true });
      toast('Scheduled as ASAP');
      onChange();
    } catch (error) {
      toast(error.message);
    }
  };
  const remove = async () => {
    if (!confirm('Remove this history entry?')) return;
    try {
      await api.deleteHistory(entry.id);
      onChange();
    } catch (error) {
      toast(error.message);
    }
  };

  const flags = [entry.effort ? `${entry.effort} effort` : 'default effort'];
  if (entry.attachments?.length) flags.push(`${entry.attachments.length} image${entry.attachments.length > 1 ? 's' : ''}`);

  return el('article', { class: 'card task' },
    el('div', { class: 'card-head' },
      el('div', {},
        el('div', { class: 'card-title' }, entry.projectName),
        el('div', { class: 'card-sub' }, [entry.sessionName, entry.machineName].filter(Boolean).join(' · '))),
      el('span', { class: 'card-sub' }, relative(entry.createdAt))),
    el('div', { class: 'task-flags' },
      entry.ok === false ? el('span', { class: 'pill status-failed', title: entry.message || '' }, 'Failed to start') : null,
      flags.map((f) => el('span', { class: 'pill muted' }, f))),
    entry.ok === false && entry.message ? el('div', { class: 'card-sub' }, entry.message) : null,
    prompt,
    el('div', { class: 'card-actions' },
      el('button', { class: 'small-button', onClick: reschedule }, 'Restart ASAP'),
      el('button', { class: 'small-button', onClick: remove }, 'Remove')));
}

export function createHistoryView(root, { onChange }) {
  const expanded = new Set();
  return {
    update(entries) {
      if (!entries.length) {
        root.replaceChildren(
          el('div', { class: 'history' },
            el('div', { class: 'empty small' }, el('strong', {}, 'No prompt history'), 'Opening prompts of scheduled sessions appear here, including ones that failed to start.')));
        return;
      }
      root.replaceChildren(
        el('div', { class: 'history' },
          el('div', { class: 'stack' }, entries.map((e) => historyCard(e, { expanded, onChange })))));
    },
  };
}
