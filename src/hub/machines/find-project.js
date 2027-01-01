import { HttpError } from '../http/respond.js';

const sameName = (a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase();

// The hub's own machine reaches it over loopback, so its sessions carry no machine tag.
const isHubMachine = (machine) => machine.nameTag === '';

/**
 * The machine and project a hand-off goes to: on the named machine when given, else the hub's
 * machine when it is online and has the project, else the first online machine with it, else the
 * first machine that has it at all.
 */
export function findProject(registry, projectName, machineName = null) {
  const matches = [];
  for (const machine of registry.list()) {
    if (machineName && !sameName(machine.name, machineName) && machine.id !== machineName) continue;
    const project = machine.projects.find((p) => p.name === projectName);
    if (project) matches.push({ machine, project });
  }
  if (!matches.length) throw new HttpError(404, machineName ? `No project "${projectName}" on ${machineName}` : 'Unknown project');
  return matches.find((m) => m.machine.online && isHubMachine(m.machine))
    || matches.find((m) => m.machine.online) || matches[0];
}
