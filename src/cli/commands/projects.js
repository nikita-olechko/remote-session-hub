import { agentRequest } from '../../agent/hub/request.js';

/** Lists every machine's projects and running sessions, to find which session a piece of work belongs to. */
export default async function projects({ flags }) {
  const { machines } = await agentRequest('/api/agent/projects', {});
  for (const m of machines) {
    console.log(`${m.name} (${m.online ? 'online' : 'offline'})`);
    console.log(`  projects: ${m.projects.join(', ') || '(none)'}`);
    for (const s of flags.sessions ? m.sessions : []) console.log(`  session: ${s.name} [${s.project || '?'}] ${s.status || ''}`);
  }
}
