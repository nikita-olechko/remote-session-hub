import { api } from '../api.js';
import { el } from '../dom.js';
import { openSheet } from './sheet.js';

const CLAUDE_CODE_URL = 'https://claude.ai/code';
const INVALID_FOLDER = /[<>:"/\\|?*\x00-\x1f]|^\.|[. ]$/;
const REPO_NAME = /^[A-Za-z0-9._-]{1,100}$/;
const toRepoName = (folder) => folder.trim().replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 100);

/** Picks a root and a folder under it (existing or new, at any depth), then starts a session there. */
export function openNewProjectSheet(machine) {
  const state = {
    rootId: machine.roots[0]?.id,
    existing: [],
    created: [],
    listing: null,
    repo: false,
    repoName: '',
    repoNameEdited: false,
    visibility: 'private',
  };
  const segments = () => [...state.existing, ...state.created];
  const root = () => machine.roots.find((r) => r.id === state.rootId);
  const folderName = () => segments().at(-1) || '';
  const listingKey = () => JSON.stringify([state.rootId, state.existing]);

  const rootPicker = el('div', { class: 'segmented' });
  const crumbs = el('nav', { class: 'crumbs', 'aria-label': 'Folder' });
  const folders = el('div', { class: 'list folder-list' });
  const newFolder = el('input', {
    class: 'field', placeholder: 'New folder name', autocapitalize: 'off', spellcheck: false,
    onKeydown: (e) => e.key === 'Enter' && addFolder(),
  });
  const repoName = el('input', {
    class: 'field', placeholder: 'Repository name', autocapitalize: 'off', spellcheck: false,
    onInput: () => { state.repoName = repoName.value; state.repoNameEdited = true; },
  });
  const visibility = el('div', { class: 'segmented' });
  const repoFields = el('div', { class: 'repo-fields' }, repoName, visibility);
  const repoCheck = el('input', { type: 'checkbox', onChange: () => { state.repo = repoCheck.checked; renderRepo(); } });
  const repoNote = el('div', { class: 'hint' });
  const label = el('input', { class: 'field', placeholder: 'Session name (optional)', maxlength: 60, spellcheck: false });
  const result = el('div');
  const start = el('button', { class: 'primary', onClick: () => submit() });
  let close;

  function navigate(existing, created = []) {
    state.existing = existing;
    state.created = created;
    if (!state.repoNameEdited) state.repoName = toRepoName(folderName());
    result.replaceChildren();
    if (!created.length) state.listing = null;
    render();
    if (!created.length) loadListing();
  }

  async function loadListing() {
    const key = listingKey();
    let listing;
    try {
      listing = await api.folders(machine.id, state.rootId, state.existing);
    } catch (error) {
      listing = { error: error.message };
    }
    if (key !== listingKey() || state.created.length) return;
    state.listing = listing;
    renderFolders();
    renderRepo();
  }

  function addFolder() {
    const name = newFolder.value.trim();
    if (!name) return;
    if (INVALID_FOLDER.test(name)) {
      result.replaceChildren(el('div', { class: 'result failed' }, `"${name}" is not a valid folder name`));
      return;
    }
    newFolder.value = '';
    const match = !state.created.length && state.listing?.folders?.find((f) => f.name.toLowerCase() === name.toLowerCase());
    if (match) navigate([...state.existing, match.name]);
    else navigate(state.existing, [...state.created, name]);
    newFolder.focus();
  }

  function renderRoots() {
    rootPicker.replaceChildren(...machine.roots.map((r) => el('button', {
      class: 'segment', 'aria-pressed': String(r.id === state.rootId), title: r.path,
      onClick: () => { state.rootId = r.id; navigate([]); },
    }, r.label)));
  }

  function renderCrumbs() {
    const last = segments().length;
    const crumb = (label, depth, onClick) => el('button', {
      class: `crumb${depth > state.existing.length ? ' new' : ''}`, 'aria-current': String(depth === last), onClick,
    }, label);
    const parts = [
      crumb(root()?.label || 'Root', 0, () => navigate([])),
      ...state.existing.map((name, i) => crumb(name, i + 1, () => navigate(state.existing.slice(0, i + 1)))),
      ...state.created.map((name, i) => crumb(name, state.existing.length + i + 1, () => navigate(state.existing, state.created.slice(0, i + 1)))),
    ];
    crumbs.replaceChildren(...parts.flatMap((part, i) => (i ? [el('span', { class: 'crumb-sep', 'aria-hidden': 'true' }, '/'), part] : [part])));
  }

  function renderFolders() {
    const note = (text, failed) => folders.replaceChildren(el('div', { class: `folder-empty${failed ? ' failed' : ''}` }, text));
    if (state.created.length) return note('New folder, created when the session starts. Add another folder to go deeper.');
    const { listing } = state;
    if (!listing) return note('Loading…');
    if (listing.error) return note(listing.error, true);
    if (!listing.folders.length) return note('No subfolders yet');
    folders.replaceChildren(...listing.folders.map((f) => el('button', {
      class: 'project folder', onClick: () => navigate([...state.existing, f.name]),
    },
    el('div', { class: 'project-name' }, f.name, f.repo && el('span', { class: 'pill muted' }, 'repo')),
    el('span', { class: 'chevron', 'aria-hidden': 'true' }, '›'))));
  }

  function renderRepo() {
    const alreadyRepo = !state.created.length && state.listing?.isRepo;
    repoCheck.disabled = alreadyRepo || !segments().length;
    if (repoCheck.disabled) repoCheck.checked = state.repo = false;
    repoNote.textContent = alreadyRepo ? 'This folder is already a git repository.' : '';
    repoNote.hidden = !alreadyRepo;
    repoFields.hidden = !state.repo;
    repoName.value = state.repoName;
    visibility.replaceChildren(...['private', 'public'].map((v) => el('button', {
      class: 'segment', 'aria-pressed': String(state.visibility === v), onClick: () => { state.visibility = v; renderRepo(); },
    }, v)));
    renderStart();
  }

  function renderStart() {
    const name = folderName();
    start.disabled = !name;
    start.textContent = name ? `Start session in ${name}` : 'Pick or create a folder';
  }

  function render() {
    renderRoots();
    renderCrumbs();
    renderFolders();
    renderRepo();
  }

  async function submit() {
    const repo = state.repo ? { name: state.repoName.trim(), visibility: state.visibility } : null;
    if (repo && !REPO_NAME.test(repo.name)) {
      result.replaceChildren(el('div', { class: 'result failed' }, 'Repository names can only use letters, numbers, ".", "-" and "_"'));
      return;
    }
    start.disabled = true;
    start.textContent = 'Starting…';
    try {
      const { message } = await api.newProject(machine.id, state.rootId, segments(), repo, label.value);
      result.replaceChildren(el('div', { class: 'result' }, el('div', {}, message),
        el('a', { href: CLAUDE_CODE_URL, target: '_blank', rel: 'noopener' }, 'Open Claude Code →')));
      start.hidden = true;
    } catch (error) {
      result.replaceChildren(el('div', { class: 'result failed' }, error.message));
      start.disabled = false;
      start.textContent = 'Try again';
    }
  }

  close = openSheet('New project',
    el('h2', {}, 'New project'),
    el('div', { class: 'path' }, `on ${machine.name}`),
    el('div', { class: 'schedule-form' },
      el('div', { class: 'label' }, 'Location'),
      rootPicker,
      crumbs,
      folders,
      el('div', { class: 'new-folder' }, newFolder, el('button', { class: 'small-button', onClick: addFolder }, 'Add folder')),
      el('div', { class: 'label' }, 'Repository'),
      el('label', { class: 'check' }, repoCheck, el('span', {}, 'Create a personal GitHub repository')),
      repoNote,
      repoFields,
      el('div', { class: 'label' }, 'Session name'),
      label,
      result,
      el('div', { class: 'actions' }, start, el('button', { class: 'link-button', onClick: () => close() }, 'Cancel'))));
  navigate([]);
}
