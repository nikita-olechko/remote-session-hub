import { el } from '../dom.js';
import { openLaunchSheet } from './launch-sheet.js';
import { openNewProjectSheet } from './new-project-sheet.js';

function groupBy(items, key) {
  const groups = new Map();
  for (const item of items) {
    const value = key(item);
    if (!groups.has(value)) groups.set(value, []);
    groups.get(value).push(item);
  }
  return groups;
}

function matches(project, query) {
  if (!query) return true;
  const haystack = `${project.category} ${project.name} ${project.relativePath} ${project.summary}`.toLowerCase();
  return query.toLowerCase().split(/\s+/).every((term) => haystack.includes(term));
}

function machineChips(machines, selectedId, onSelect) {
  return el('nav', { class: 'machines', 'aria-label': 'Machines' },
    machines.map((m) => el('button', {
      class: 'machine-chip',
      'aria-pressed': String(m.id === selectedId),
      onClick: () => onSelect(m.id),
    }, el('span', { class: `dot${m.online ? ' online' : ''}`, title: m.online ? 'Online' : 'Offline' }), m.name)));
}

function projectList(machine, query, options) {
  if (!machine.online) {
    return el('div', { class: 'empty' }, el('strong', {}, `${machine.name} is offline`),
      'Sessions can be started once the connector is running on it again.');
  }
  const visible = machine.projects.filter((p) => matches(p, query));
  if (!visible.length) return el('div', { class: 'empty' }, el('strong', {}, 'No projects found'));

  return [...groupBy(visible, (p) => p.category || 'Projects')].map(([category, projects]) =>
    el('section', { class: 'category' },
      el('h2', { class: 'category-title' }, category),
      [...groupBy(projects, (p) => p.group || '')].flatMap(([group, items]) => [
        group ? el('h3', { class: 'group-title' }, group) : null,
        projectRows(machine, items, options),
      ])));
}

function projectRows(machine, projects, options) {
  return el('div', { class: 'list' }, projects.map((p) => el('button', {
    class: 'project',
    onClick: () => openLaunchSheet(machine, p, options),
  },
  el('div', {}, el('div', { class: 'project-name' }, p.name), p.summary && el('div', { class: 'project-summary' }, p.summary)),
  el('span', { class: 'chevron', 'aria-hidden': 'true' }, '›'))));
}

export function createProjectsView(root, options = {}) {
  const state = { machines: [], selectedId: null, query: '' };
  const search = el('input', {
    class: 'field search', type: 'search', placeholder: 'Search projects',
    onInput: (e) => { state.query = e.target.value; renderBody(); },
  });
  const newProject = el('button', { class: 'secondary new-project', onClick: () => openNewProjectSheet(selected()) }, '+ New project');
  const toolbar = el('div', { class: 'toolbar' }, search, newProject);
  const header = el('div');
  const body = el('div');
  root.replaceChildren(header, toolbar, body);

  const selected = () => state.machines.find((m) => m.id === state.selectedId);

  function renderBody() {
    const machine = selected();
    const content = machine ? projectList(machine, state.query, options)
      : el('div', { class: 'empty' }, el('strong', {}, 'No machines connected'),
        'Start the connector on a machine and it will appear here.');
    body.replaceChildren(...[content].flat(2));
  }

  function render() {
    const scrolled = header.querySelector('.machines')?.scrollLeft || 0;
    const row = machineChips(state.machines, state.selectedId, (id) => {
      state.selectedId = id;
      render();
    });
    header.replaceChildren(row);
    row.scrollLeft = scrolled;
    row.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    toolbar.hidden = !selected()?.online;
    newProject.hidden = !selected()?.roots?.length;
    renderBody();
  }

  return {
    update(machines) {
      state.machines = [...machines].sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name));
      if (!selected()) state.selectedId = state.machines[0]?.id ?? null;
      render();
    },
  };
}
