import fs from 'node:fs';
import { createLogger } from '../../shared/log.js';
import { createGithubRepo } from '../folders/github.js';
import { resolveFolder } from '../folders/resolve.js';
import { launchSession } from '../launch/launcher.js';

const log = createLogger('agent');

/** Creates the folder (and optionally a GitHub repo for it), then starts a session in it. */
export async function newProject(command, { catalog, config }) {
  const { root, dir } = resolveFolder(config.roots, command.rootId, command.path);
  if (!command.path.length) return { ok: false, message: 'Pick or create a folder inside the root' };
  const created = !fs.existsSync(dir);
  fs.mkdirSync(dir, { recursive: true });
  const steps = [created ? `Created ${dir}` : `Using ${dir}`];

  if (command.repo) {
    try {
      steps.push(`created ${await createGithubRepo(dir, command.repo)}`);
    } catch (error) {
      return { ok: false, message: `${steps[0]}, but creating the repository failed: ${error.message}` };
    }
  }

  catalog.refresh();
  const project = catalog.describeFolder(root, dir);
  const { name, via, existing } = await launchSession(project, config, { label: command.label });
  if (existing) return { ok: false, existing, message: `${steps.join(', ')}; a session is already running there` };
  log.info(`new project: ${steps.join(', ')}; launched "${name}" via ${via}`);
  return { ok: true, sessionName: name, message: `${steps.join(', ')} and started "${name}" in a new ${via}` };
}
