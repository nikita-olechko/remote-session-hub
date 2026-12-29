import { HttpError, readJson, sendJson } from '../http/respond.js';

export function historyRoutes({ history, store, runner, attachments, requireSession }) {
  return {
    'GET /api/history': (req, res) => {
      requireSession(req);
      sendJson(res, 200, { entries: history.list() });
    },

    'POST /api/history/reschedule': async (req, res) => {
      requireSession(req);
      const { id, runAt, asap } = await readJson(req);
      const entry = history.get(id);
      if (!entry) throw new HttpError(404, 'History entry not found');
      const task = store.create({
        machineId: entry.machineId,
        machineName: entry.machineName,
        projectId: entry.projectId,
        projectName: entry.projectName,
        kind: 'session',
        prompt: entry.prompt,
        runAt: asap ? new Date().toISOString() : new Date(runAt).toISOString(),
        effort: entry.effort,
        attachments: (entry.attachments || []).filter(attachments.has),
        asap: asap === true,
        closeExisting: false,
        carryContext: false,
        note: null,
      });
      runner.tick();
      sendJson(res, 200, { task });
    },

    'POST /api/history/delete': async (req, res) => {
      requireSession(req);
      const { id } = await readJson(req);
      if (!history.remove(id)) throw new HttpError(404, 'History entry not found');
      sendJson(res, 200, { ok: true });
    },
  };
}
