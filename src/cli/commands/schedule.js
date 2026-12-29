import { agentRequest } from '../../agent/hub/request.js';

const USAGE = 'Usage: schedule <project> "<ISO time or +<n>h>" "<prompt>" [--effort <level>] [--label <text>]';

/** Absolute time from an ISO string or a relative "+<hours>h". */
function resolveTime(when) {
  const relative = /^\+(\d+(?:\.\d+)?)h$/.exec(when || '');
  if (relative) return new Date(Date.now() + Number(relative[1]) * 3_600_000).toISOString();
  const date = new Date(when);
  if (Number.isNaN(date.getTime())) throw new Error(USAGE);
  return date.toISOString();
}

export default async function schedule({ positional, flags }) {
  const [project, when, ...rest] = positional;
  const prompt = rest.join(' ').trim();
  if (!project || !when || !prompt) throw new Error(USAGE);
  const { task } = await agentRequest('/api/agent/schedules', {
    project,
    prompt,
    runAt: resolveTime(when),
    effort: typeof flags.effort === 'string' ? flags.effort : null,
    label: typeof flags.label === 'string' ? flags.label : null,
  });
  console.log(`Scheduled ${task.id} in ${task.projectName} on ${task.machineName} at ${new Date(task.runAt).toLocaleString()}`);
}
