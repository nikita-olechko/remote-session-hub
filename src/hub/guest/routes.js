import { HttpError, sendJson } from '../http/respond.js';
import { guestHistory, guestMachines, guestTasks } from './redact.js';
import { COORDINATION_NOTICE, sampleApprovals, sampleAudit, sampleAutonomy, sampleTodos } from './sample-coordination.js';
import { sampleScripts } from './sample-scripts.js';
import { clearGuestCookie } from './session.js';

const SCRIPTS_NOTICE = 'Sample scripts: the real ones stay private.';

/** Read-only API for guests: real projects and sessions with names cut short and personal details removed; anything else is refused. */
export function guestRoutes({ registry, store, history }) {
  const routes = {
    'GET /api/session': (req, res) => sendJson(res, 200, { authenticated: true, guest: true }),
    'POST /api/logout': (req, res) => sendJson(res, 200, { ok: true }, { 'Set-Cookie': clearGuestCookie() }),
    'GET /api/machines': (req, res) => sendJson(res, 200, { machines: guestMachines(registry.list()) }),
    'GET /api/schedules': (req, res) => sendJson(res, 200, { tasks: guestTasks(store.list(), registry.list()) }),
    'GET /api/history': (req, res) => sendJson(res, 200, { entries: guestHistory(history.list(), registry.list()) }),
    'GET /api/scripts': (req, res) => sendJson(res, 200, { machines: sampleScripts(), notice: SCRIPTS_NOTICE }),
    'GET /api/usage': (req, res) => sendJson(res, 200, { known: false }),
    'GET /api/todos': (req, res) => sendJson(res, 200, { items: sampleTodos(guestMachines(registry.list())), notice: COORDINATION_NOTICE }),
    'GET /api/approvals': (req, res) => sendJson(res, 200, { items: sampleApprovals(guestMachines(registry.list())) }),
    'GET /api/autonomy': (req, res) => sendJson(res, 200, sampleAutonomy),
    'GET /api/inbox': (req, res) => sendJson(res, 200, { items: [] }),
    'GET /api/audit': (req, res) => {
      const match = new URL(req.url, 'http://x').searchParams.get('match');
      sendJson(res, 200, { entries: sampleAudit(match ? match.slice(0, 40) : null), notice: COORDINATION_NOTICE });
    },
  };

  return (route, req, res) => {
    const handler = routes[route];
    if (!handler) throw new HttpError(403, 'View-only demo: sessions can’t be started or changed here');
    return handler(req, res);
  };
}
