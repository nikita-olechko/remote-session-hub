import path from 'node:path';
import { projectId } from '../projects/identity.js';
import { normalizeRoot } from '../projects/roots.js';

const INVALID_NAME = /[<>:"/\\|?*\x00-\x1f]|^\.|[. ]$|^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i;
const MAX_NAME = 100;
const MAX_DEPTH = 12;

export const isValidFolderName = (name) => typeof name === 'string' && name.length > 0 && name.length <= MAX_NAME && !INVALID_NAME.test(name);

/** Scanned roots a new project can be created in, with a stable id for each. */
export function browsableRoots(roots) {
  return roots.map(normalizeRoot).filter((r) => !r.single).map((r) => ({ id: projectId(r.path), label: r.label || path.basename(r.path), path: r.path }));
}

/** Absolute folder for `segments` under the root `rootId`; throws on an unknown root or an unsafe name. */
export function resolveFolder(roots, rootId, segments) {
  const root = browsableRoots(roots).find((r) => r.id === rootId);
  if (!root) throw new Error('Unknown project root');
  if (!Array.isArray(segments) || segments.length > MAX_DEPTH) throw new Error('Invalid folder path');
  const bad = segments.find((s) => !isValidFolderName(s));
  if (bad !== undefined) throw new Error(`"${bad}" is not a valid folder name`);
  const dir = path.resolve(root.path, ...segments);
  const relative = path.relative(root.path, dir);
  if (relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('Folder is outside the root');
  return { root, dir };
}
