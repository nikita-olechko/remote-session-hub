import fs from 'node:fs';
import { createLogger } from '../../shared/log.js';
import { continueSession } from '../launch/launcher.js';
import { disconnectedRecords, findRunning, forgetRunning } from '../launch/running.js';

const log = createLogger('agent');

function readSpec(file) {
  try {
    return file ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  } catch {
    return {};
  }
}

/**
 * Restarts every connector session whose terminal died without a clean exit, continuing its last
 * conversation (`claude --remote-control <name> --continue`). Folders something else now serves are skipped.
 */
export async function restartDisconnected(catalog, config) {
  catalog.refresh();
  const results = [];
  for (const record of disconnectedRecords()) {
    const project = catalog.get(record.projectId);
    const running = project ? findRunning(project) : null;
    forgetRunning(record.projectId);
    if (!project || running) {
      results.push({ projectId: record.projectId, ok: false, message: project ? `${project.name} is already served by another session` : 'Project no longer exists' });
      continue;
    }
    const { name, via } = await continueSession(project, config, readSpec(record.specFile));
    log.info(`reconnected "${name}" in ${project.path} via ${via}`);
    results.push({ projectId: project.id, ok: true, name, message: `Reconnected "${name}" in a new ${via}` });
  }
  return results;
}
