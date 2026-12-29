import { readJson, sendJson } from '../http/respond.js';

/** Owner routes for the kill switch and the activity log. */
export function autonomyRoutes({ autonomy, audit, requireSession }) {
  return {
    'GET /api/autonomy': (req, res) => {
      requireSession(req);
      sendJson(res, 200, { ...autonomy.state(), limits: autonomy.limits });
    },

    'POST /api/autonomy': async (req, res) => {
      requireSession(req);
      const { paused } = await readJson(req);
      const state = autonomy.setPaused(paused === true);
      audit.record(state.paused ? 'autonomy-paused' : 'autonomy-resumed', { by: 'owner' });
      sendJson(res, 200, { ...state, limits: autonomy.limits });
    },

    'GET /api/audit': (req, res) => {
      requireSession(req);
      const match = new URL(req.url, 'http://x').searchParams.get('match');
      sendJson(res, 200, { entries: audit.read({ limit: 300, match: match ? match.slice(0, 40) : null }) });
    },
  };
}
