import { api } from './api.js';
import { el, toast } from './dom.js';
import { createActivityView } from './views/activity.js';
import { createDashboardView } from './views/dashboard.js';
import { createHistoryView } from './views/history.js';
import { renderLogin } from './views/login.js';
import { createProjectsView } from './views/projects.js';
import { createScriptsView } from './views/scripts.js';
import { createTasksView } from './views/tasks.js';
import { renderUsageBadge } from './views/usage-badge.js';

const REFRESH_MS = 10_000;
const ALL_TABS = [['projects', 'Projects'], ['tasks', 'Tasks'], ['dashboard', 'Dashboard'], ['scripts', 'Scripts'], ['history', 'History'], ['activity', 'Activity']];
const OWNER_ONLY = new Set(['tasks', 'activity']);
let TABS = ALL_TABS;
let TAB_IDS = new Set(TABS.map(([id]) => id));
const root = document.getElementById('app');
const logout = document.getElementById('logout');
const usageBadge = document.getElementById('usage');
let refreshTimer;

function showLogin() {
  clearInterval(refreshTimer);
  logout.hidden = true;
  usageBadge.hidden = true;
  root.classList.remove('wide');
  renderLogin(root, async () => showApp(await api.session().catch(() => ({}))), signIn);
}

const currentTab = () => { const h = location.hash.slice(1); return TAB_IDS.has(h) ? h : 'projects'; };

async function showApp({ guest = false } = {}) {
  logout.hidden = false;
  TABS = ALL_TABS.filter(([id]) => !guest || !OWNER_ONLY.has(id));
  TAB_IDS = new Set(TABS.map(([id]) => id));
  const panes = Object.fromEntries(TABS.map(([id]) => [id, el('div')]));
  const tabs = el('nav', { class: 'tabs', 'aria-label': 'Views' }, TABS.map(([id, label]) =>
    el('a', { class: 'tab', href: `#${id}`, 'data-tab': id }, label)));
  root.replaceChildren(tabs, ...Object.values(panes));

  const refresh = async () => {
    try {
      const [{ machines }, { tasks }, usage, historyData, scriptsData, todoData] = await Promise.all([
        api.machines(), api.schedules(), api.usage().catch(() => null), api.history().catch(() => ({ entries: [] })),
        currentTab() === 'scripts' ? api.scripts() : null,
        tasksView ? api.todos().catch(() => null) : null,
      ]);
      if (todoData) {
        const [approvals, autonomy, inbox] = currentTab() === 'tasks'
          ? await Promise.all([api.approvals().catch(() => null), api.autonomy().catch(() => null), api.inbox().catch(() => null)])
          : [null, null, null];
        tasksView.update(todoData.items || [], machines, { approvals: approvals?.items, autonomy, inbox: inbox?.items });
      }
      if (activityView && currentTab() === 'activity') activityView.update();
      if (scriptsData) scriptsView.update(scriptsData.machines || [], scriptsData.notice);
      projects.update(machines);
      dashboard.update({ machines, tasks });
      historyView.update(historyData.entries || []);
      renderUsageBadge(usageBadge, usage);
    } catch (error) {
      if (error.status === 401) showLogin();
      else toast(error.message);
    }
  };
  const projects = createProjectsView(panes.projects, { onScheduled: refresh });
  const dashboard = createDashboardView(panes.dashboard, { onChange: refresh });
  const historyView = createHistoryView(panes.history, { onChange: refresh });
  const scriptsView = createScriptsView(panes.scripts);
  const tasksView = panes.tasks ? createTasksView(panes.tasks, { onChange: refresh }) : null;
  const activityView = panes.activity ? createActivityView(panes.activity) : null;

  const selectTab = () => {
    const tab = currentTab();
    for (const [id, pane] of Object.entries(panes)) pane.hidden = id !== tab;
    tabs.querySelectorAll('.tab').forEach((t) => t.setAttribute('aria-current', String(t.dataset.tab === tab)));
    root.classList.toggle('wide', tab !== 'projects');
  };
  window.onhashchange = () => {
    selectTab();
    if (['scripts', 'tasks', 'activity'].includes(currentTab())) refresh();
  };
  selectTab();

  await refresh();
  clearInterval(refreshTimer);
  refreshTimer = setInterval(() => document.visibilityState === 'visible' && refresh(), REFRESH_MS);
}

logout.addEventListener('click', async () => {
  await api.logout().catch(() => {});
  showLogin();
});

const { authenticated, guest, ...signIn } = await api.session().catch(() => ({ authenticated: false }));
if (authenticated) showApp({ guest });
else showLogin();
