import { HttpError, readJson, sendJson } from '../http/respond.js';
import { parseTaskInput } from '../schedules/store.js';

/** Lets a connector-managed session schedule a prompt that starts a new session in a project. */
export function agentScheduleRoutes({ store, registry, runner, requireAgent }) {
  function target(projectName) {
    for (const machine of registry.list()) {
      const project = machine.projects.find((p) => p.name === projectName);
      if (project) return { machineId: machine.id, machineName: machine.name, projectId: project.id, projectName: project.name };
    }
    throw new HttpError(404, 'Unknown project');
  }

  return {
    'POST /api/agent/schedules': async (req, res) => {
      requireAgent(req);
      const body = await readJson(req);
      let fields;
      try {
        fields = parseTaskInput({ ...body, kind: 'session', asap: false, closeExisting: false, attachments: [] });
      } catch (error) {
        throw new HttpError(400, error.message);
      }
      const task = store.create({ ...target(body.project), ...fields, note: null });
      runner.tick();
      sendJson(res, 200, { task });
    },
  };
}
