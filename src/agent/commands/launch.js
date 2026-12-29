import { createLogger } from '../../shared/log.js';
import { launchSession } from '../launch/launcher.js';

const log = createLogger('agent');

/** Starts a Remote Control session for the project, unless one is running and replacing was not asked for. */
export async function launch(command, project, config) {
  const { name, via, replaced, stoppedCleanly, existing } = await launchSession(project, config, { replace: Boolean(command.replace), label: command.label });
  if (existing) {
    return { ok: false, existing, message: `A session is already running in ${project.name} on ${config.machineName}` };
  }
  log.info(`launched "${name}" in ${project.path} via ${via}${replaced ? ' (replaced previous session)' : ''}`);
  const note = replaced ? `. The previous session was closed${stoppedCleanly ? '' : ' forcefully'}` : '';
  return { ok: true, sessionName: name, message: `Started "${name}" in a new ${via}${note}` };
}
