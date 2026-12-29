import fs from 'node:fs';
import path from 'node:path';
import { readOriginRemote } from './git-remote.js';
import { projectId } from './identity.js';
import { categoryName, groupName, normalizeRoot } from './roots.js';

const MAX_DEPTH = 4;
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'vendor', 'target', '__pycache__', '.venv', 'venv']);

function isRepo(dir) {
  return fs.existsSync(path.join(dir, '.git'));
}

function subdirectories(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && !d.name.startsWith('.') && !SKIP_DIRS.has(d.name))
      .map((d) => path.join(dir, d.name));
  } catch {
    return [];
  }
}

export function toProject(root, dir) {
  const relative = path.relative(root.path, dir).split(path.sep).join('/');
  const name = (root.single && root.name) || path.basename(dir);
  return {
    id: projectId(dir),
    name,
    category: categoryName(root),
    group: groupName(path.posix.dirname(relative)),
    relativePath: relative || name,
    path: dir,
    remote: readOriginRemote(dir),
  };
}

function scanRoot(root) {
  if (root.single) return fs.existsSync(root.path) ? [toProject(root, root.path)] : [];
  /** Repos under `dir`; a folder holding no repo at all is listed as a project itself. */
  const walk = (dir, depth) => {
    if (isRepo(dir)) return [{ ...toProject(root, dir), repo: true }];
    const found = depth < MAX_DEPTH ? subdirectories(dir).flatMap((sub) => walk(sub, depth + 1)) : [];
    return found.some((p) => p.repo) || depth === 0 ? found : [toProject(root, dir)];
  };
  return walk(root.path, 0).map(({ repo, ...p }) => p).sort((a, b) => a.group.localeCompare(b.group) || a.name.localeCompare(b.name));
}

/** Repos under each root, keeping the configured root order. */
export function scanRoots(roots) {
  return roots.map(normalizeRoot).flatMap(scanRoot);
}
