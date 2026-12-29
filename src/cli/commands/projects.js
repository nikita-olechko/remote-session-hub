import { agentRequest } from '../../agent/hub/request.js';

/** One line on what a machine offers: connector version, OS, typing, tools. */
export function describeMachine(m, hubVersion) {
  const info = m.info;
  if (!info) return 'capabilities unknown (connector predates capability reports; it needs a git pull and restart)';
  return [
    `connector ${info.version || '?'}${m.outdated ? ` (differs from the hub's ${hubVersion}: one of them needs a git pull and restart)` : ''}`,
    info.platform,
    info.canType ? 'sessions can be typed into' : 'no typing into sessions',
    info.chrome ? 'Chrome' : null,
    info.mcp?.length ? `MCP: ${info.mcp.join(', ')}` : null,
    info.apps?.length ? `windows-mcp apps: ${info.apps.length}` : null,
  ].filter(Boolean).join(' · ');
}

/** Lists every machine's projects and running sessions, to find which session a piece of work belongs to. */
export default async function projects({ flags }) {
  const { machines, hubVersion, paused } = await agentRequest('/api/agent/projects', {});
  if (paused) console.log('Hand-offs and automatic wake-ups are paused on the Tasks page.');
  for (const m of machines) {
    console.log(`${m.name} (${m.online ? 'online' : 'offline'}) — ${describeMachine(m, hubVersion)}`);
    if (flags.apps && m.info?.apps?.length) console.log(`  apps: ${m.info.apps.join(', ')}`);
    console.log(`  projects: ${m.projects.join(', ') || '(none)'}`);
    for (const s of flags.sessions ? m.sessions : []) {
      const extra = [s.canMessage ? null : 'no terminal', s.tasks?.length ? `tasks ${s.tasks.join(', ')}` : null].filter(Boolean).join('; ');
      console.log(`  session: ${s.name} [${s.project || '?'}] ${s.status || ''}${extra ? ` (${extra})` : ''}`);
    }
  }
}
