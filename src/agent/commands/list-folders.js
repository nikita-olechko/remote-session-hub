import { isRepo, listSubfolders } from '../folders/list.js';
import { resolveFolder } from '../folders/resolve.js';

/** Subfolders of a folder under a project root, for picking where a new project goes. */
export async function listFolders(command, { config }) {
  const { dir } = resolveFolder(config.roots, command.rootId, command.path);
  return { ok: true, message: '', folders: listSubfolders(dir), isRepo: isRepo(dir) };
}
