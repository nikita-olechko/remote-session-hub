import { api } from '../api.js';
import { el } from '../dom.js';
import { sessionLabelPreview } from '../session-name.js';
import { openScheduleSheet } from './schedule-sheet.js';
import { openSheet } from './sheet.js';

const CLAUDE_CODE_URL = 'https://claude.ai/code';

function runningFor(iso) {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (!Number.isFinite(minutes) || minutes < 1) return 'running for under a minute';
  if (minutes < 60) return `running for ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `running for ${hours} h ${minutes % 60} min`;
  return `running for ${Math.floor(hours / 24)} days`;
}

export function openLaunchSheet(machine, project, { onScheduled } = {}) {
  let close;
  const result = el('div');
  const sessionPreview = el('dd');
  const label = el('input', {
    class: 'field', placeholder: 'Session name (optional)', maxlength: 60, spellcheck: false,
    onInput: () => renderPreview(),
    onKeydown: (e) => e.key === 'Enter' && !start.hidden && !start.disabled && launch(false),
  });
  const renderPreview = () => { sessionPreview.textContent = sessionLabelPreview(project.name, label.value, machine.nameTag ?? machine.name); };
  const start = el('button', { class: 'primary', onClick: () => launch(false) }, `Start session on ${machine.name}`);
  const replace = el('button', { class: 'danger-button', hidden: true, onClick: () => launch(true) }, 'Close it and start a new session');
  const schedule = el('button', {
    class: 'secondary',
    onClick: () => {
      close();
      openScheduleSheet({
        machineId: machine.id,
        machineName: machine.name,
        projectId: project.id,
        projectName: project.name,
        sessions: (machine.sessions || []).filter((s) => s.projectId === project.id),
        onSaved: onScheduled,
      });
    },
  }, 'Schedule a prompt…');
  const cancel = el('button', { class: 'link-button', onClick: () => close() }, 'Cancel');

  function showExisting(existing) {
    const row = (label, value) => value && [el('dt', {}, label), el('dd', {}, value)];
    result.replaceChildren(el('div', { class: 'result' },
      el('strong', {}, `Something is already running in ${project.name}`),
      el('dl', { class: 'meta existing' },
        row('Running', existing.kind || 'Remote Control'),
        row('Name', existing.name),
        row('Machine', machine.name),
        row('Started', existing.startedAt && `${new Date(existing.startedAt).toLocaleString()} (${runningFor(existing.startedAt)})`),
        row('Status', existing.status)),
      el('a', { href: existing.url, target: '_blank', rel: 'noopener' }, 'Open it in Claude Code →'),
      el('p', { class: 'result-hint' },
        'You can start another session in it from Claude Code right away. Replacing it takes a few minutes, ' +
        'because Claude keeps the folder reserved after a server closes.')));
    start.hidden = true;
    replace.hidden = false;
    replace.disabled = false;
    replace.textContent = 'Close it and start a new session';
    cancel.textContent = 'Keep it';
  }

  async function launch(replaceExisting) {
    const button = replaceExisting ? replace : start;
    button.disabled = true;
    button.textContent = replaceExisting ? 'Replacing…' : 'Starting…';
    try {
      const { message } = await api.launch(machine.id, project.id, replaceExisting, label.value);
      result.replaceChildren(el('div', { class: 'result' },
        el('div', {}, message),
        el('a', { href: CLAUDE_CODE_URL, target: '_blank', rel: 'noopener' }, 'Open Claude Code →')));
      start.hidden = true;
      replace.hidden = true;
      cancel.textContent = 'Done';
    } catch (error) {
      if (error.data?.existing) return showExisting(error.data.existing);
      result.replaceChildren(el('div', { class: 'result failed' }, error.message));
      button.disabled = false;
      button.textContent = 'Try again';
    }
  }

  close = openSheet(project.name,
    el('h2', {}, project.name),
    el('div', { class: 'path' }, project.relativePath),
    project.summary && el('p', { class: 'summary' }, project.summary),
    el('dl', { class: 'meta' },
      el('dt', {}, 'Session'), sessionPreview,
      el('dt', {}, 'Context'), el('dd', {}, project.curated ? 'Curated project description' : 'README excerpt')),
    label,
    result,
    el('div', { class: 'actions' }, start, replace, schedule, cancel));
  renderPreview();
  label.focus();
}
