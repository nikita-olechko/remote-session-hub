import { archiveStale, findStale } from '../../agent/sessions/cleanup/index.js';
import { loadConfig } from '../../shared/config.js';

export default async function cleanSessions({ flags }) {
  const { sessionCleanup } = loadConfig();
  const { stale, held, archived = [], failed = [] } = flags['dry-run'] ? await findStale(sessionCleanup) : await archiveStale(sessionCleanup);
  if (!stale.length) console.log('Nothing to archive');
  if (flags['dry-run']) for (const s of stale) console.log(`would archive  ${s.name}  (${s.reason})`);
  for (const s of archived) console.log(`archived       ${s.name}  (${s.reason})`);
  for (const s of failed) console.log(`did not close  ${s.name}  (${s.reason})`);
  for (const s of held) console.log(`kept           ${s.name}  (${s.reason}; open task "${s.task}")`);
}
