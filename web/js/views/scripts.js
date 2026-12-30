import { el } from '../dom.js';
import { formatWhen, relative } from '../time.js';

const FILTERS = [['mine', 'Yours'], ['other', 'Other software'], ['all', 'All']];
const GROUPS = [
  ['connector', 'Connector', 'Things the connector itself runs: the usage window scheduler and prompts waiting to be sent.'],
  ['task', 'Scheduled tasks', 'Windows Task Scheduler tasks, by next run.'],
  ['startup', 'Startup items', 'Startup-folder shortcuts and Run keys, started at logon.'],
  ['process', 'Background processes', 'Script processes running on their own, not started by a task listed above.'],
];
const STATE_LABELS = { running: 'Running', ready: 'Ready', enabled: 'At logon', disabled: 'Disabled' };

const when = (iso) => (iso ? [el('strong', {}, formatWhen(iso)), el('span', { class: 'muted' }, ` · ${relative(iso)}`)] : el('span', { class: 'muted' }, '—'));

function resultPill(result) {
  if (!result) return null;
  const tone = result.ok === true ? 'ok' : result.ok === false ? 'failed' : 'neutral';
  return el('span', { class: `pill result-${tone}`, title: result.code !== null && result.code !== undefined ? `Result code ${result.code}` : '' }, result.text);
}

function processSummary(processes) {
  if (!processes.length) return null;
  const memory = processes.reduce((sum, p) => sum + (p.memoryMb || 0), 0);
  const started = processes.map((p) => p.started).filter(Boolean).sort()[0];
  return `${processes.length} process${processes.length > 1 ? 'es' : ''} · ${memory} MB${started ? ` · up since ${formatWhen(started)}` : ''}`;
}

function details(script, open) {
  const rows = [
    ['Command', el('code', { class: 'script-command' }, script.command || '—')],
    script.workingDir && ['Working folder', el('code', {}, script.workingDir)],
    script.file && ['Shortcut', el('code', {}, script.file)],
    script.owner?.path && ['Repo', [el('code', {}, script.owner.path), script.owner.remote ? el('div', { class: 'muted' }, script.owner.remote) : null]],
    script.folder && ['Task folder', script.folder],
    script.missedRuns ? ['Missed runs', String(script.missedRuns)] : null,
  ].filter(Boolean);
  const box = el('details', { class: 'script-details', open: open.has(script.id) },
    el('summary', {}, 'Details'),
    el('dl', { class: 'meta' }, rows.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)])),
    script.processes.length ? el('div', { class: 'script-processes' }, script.processes.map((p) =>
      el('div', { class: 'script-process' },
        el('div', {}, el('strong', {}, p.name), el('span', { class: 'muted' }, ` · pid ${p.pid} · ${p.memoryMb ?? '?'} MB${p.started ? ` · since ${formatWhen(p.started)}` : ''}`)),
        el('code', { class: 'script-command' }, p.command)))) : null);
  box.addEventListener('toggle', () => (box.open ? open.add(script.id) : open.delete(script.id)));
  return box;
}

function scriptCard(script, machine, open) {
  const running = processSummary(script.processes);
  const showTimes = script.kind !== 'startup' && !(script.kind === 'process');
  return el('article', { class: 'card script' },
    el('div', { class: 'card-head' },
      el('div', { class: 'script-title' },
        el('span', { class: `dot state-${script.state}`, title: STATE_LABELS[script.state] }),
        el('div', {},
          el('div', { class: 'card-title' }, script.name),
          el('div', { class: 'card-sub' }, [script.source, script.owner?.name, machine].filter(Boolean).join(' · ')))),
      el('span', { class: `pill state-${script.state}` }, STATE_LABELS[script.state] || script.state)),
    script.summary ? el('div', { class: 'script-summary' }, script.summary) : null,
    el('dl', { class: 'meta script-meta' },
      el('dt', {}, 'When'), el('dd', {}, script.trigger || '—'),
      showTimes && [el('dt', {}, 'Next run'), el('dd', {}, when(script.nextRun))],
      showTimes && [el('dt', {}, 'Last run'), el('dd', { class: 'script-last' }, when(script.lastRun), resultPill(script.lastResult))],
      running && [el('dt', {}, 'Running'), el('dd', {}, running)]),
    script.touches.length ? el('div', { class: 'task-flags' }, script.touches.map((t) => el('span', { class: 'pill muted touch' }, t))) : null,
    details(script, open));
}

const matches = (script, query) => !query || [script.name, script.summary, script.command, script.owner?.name, script.trigger, ...script.touches]
  .some((v) => v && v.toLowerCase().includes(query));

const byNextRun = (a, b) => (a.nextRun || '9999').localeCompare(b.nextRun || '9999') || a.name.localeCompare(b.name);
const ORDER = { running: 0, ready: 1, enabled: 1, disabled: 2 };
const byState = (a, b) => (ORDER[a.state] - ORDER[b.state]) || a.name.localeCompare(b.name);

/** Read-only list of the scripts each machine runs on a schedule, at logon or in the background. */
/** Splits "Label: text" so the label can be emphasised. */
const noticeParts = (notice) => {
  const at = notice.indexOf(':');
  return at > 0 ? [el('strong', {}, notice.slice(0, at + 1)), notice.slice(at + 1)] : [notice];
};

export function createScriptsView(root) {
  const open = new Set();
  const state = { filter: 'mine', query: '', machines: null, notice: null };
  const search = el('input', { class: 'field search', type: 'search', placeholder: 'Search scripts, commands, ports…', 'aria-label': 'Search scripts' });
  const segments = el('div', { class: 'segmented', role: 'group', 'aria-label': 'Show' }, FILTERS.map(([id, label]) =>
    el('button', { class: 'segment', type: 'button', 'data-filter': id, onClick: () => { state.filter = id; render(); } }, label)));
  const body = el('div', { class: 'scripts-body' });
  search.addEventListener('input', () => { state.query = search.value.trim().toLowerCase(); render(); });
  root.replaceChildren(el('div', { class: 'scripts' }, el('div', { class: 'scripts-toolbar' }, search, segments), body));

  function render() {
    segments.querySelectorAll('.segment').forEach((s) => s.setAttribute('aria-pressed', String(s.dataset.filter === state.filter)));
    if (!state.machines) return body.replaceChildren(el('div', { class: 'empty small' }, 'Loading scripts…'));
    const keep = (s) => (state.filter === 'all' || (state.filter === 'mine') === s.mine) && matches(s, state.query);
    const multi = state.machines.length > 1;
    const rows = state.machines.flatMap((m) => m.items.filter(keep).map((s) => ({ s, machine: multi ? m.machineName : null })));
    const status = state.machines.map((m) => el('div', { class: 'card-sub' },
      el('span', { class: `dot${m.online ? ' online' : ''}` }), ` ${m.machineName}`,
      m.collectedAt ? ` · checked ${relative(m.collectedAt)}` : ' · not reported yet',
      m.error ? el('span', { class: 'error-text' }, ` · ${m.error}`) : null));
    const groups = GROUPS.map(([kind, title, hint]) => {
      const items = rows.filter((r) => r.s.kind === kind).sort((a, b) => (kind === 'task' || kind === 'connector' ? byNextRun : byState)(a.s, b.s));
      if (!items.length) return null;
      return el('section', { class: 'script-group' },
        el('h2', { class: 'column-title' }, title, el('span', { class: 'count' }, String(items.length))),
        el('div', { class: 'hint' }, hint),
        el('div', { class: 'stack' }, items.map(({ s, machine }) => scriptCard(s, machine, open))));
    }).filter(Boolean);
    body.replaceChildren(
      state.notice ? el('div', { class: 'scripts-notice', role: 'note' }, ...noticeParts(state.notice)) : '',
      el('div', { class: 'scripts-status' }, status),
      ...(groups.length ? groups : [el('div', { class: 'empty small' }, el('strong', {}, 'Nothing to show'),
        state.query ? 'No script matches that search.' : 'Machines report their scripts on their next poll.')]));
  }

  render();
  return {
    update(machines, notice = null) {
      state.machines = machines;
      state.notice = notice;
      render();
    },
  };
}
