import fs from 'node:fs';
import path from 'node:path';
import { readOriginRemote } from '../projects/git-remote.js';

const WINDOWS_PATH = /[A-Za-z]:\\[^"'|<>*?\r\n]+/g;
const SYSTEM = /^[a-z]:\\(windows|program files|program files \(x86\)|programdata)(\\|$)/i;
const shallow = (p) => p.split('\\').filter(Boolean).length < 3;

/** Absolute paths mentioned in a command, trimmed to the part that exists on disk. */
export function pathsIn(...texts) {
  const found = texts.filter(Boolean).flatMap((t) => String(t).match(WINDOWS_PATH) || []);
  return found.map((p) => existingPrefix(p.trim())).filter((p) => p && !SYSTEM.test(p) && !shallow(p));
}

/** The longest leading part of `candidate` that exists, so "C:\a b\x.py --flag" resolves to "C:\a b\x.py". */
function existingPrefix(candidate) {
  let current = candidate.replace(/[\\\s]+$/, '');
  while (current.length > 3) {
    if (fs.existsSync(current)) return current;
    const cut = Math.max(current.lastIndexOf(' '), current.lastIndexOf('\\'));
    if (cut < 3) return null;
    current = current.slice(0, cut).replace(/[\\\s]+$/, '');
  }
  return null;
}

/** Finds the git repo holding a path, caching lookups per folder. */
export function createOwnerResolver(catalog) {
  const cache = new Map();

  function repoFor(start) {
    let dir = fs.existsSync(start) && fs.statSync(start).isDirectory() ? start : path.dirname(start);
    const visited = [];
    while (dir && !cache.has(dir.toLowerCase())) {
      visited.push(dir.toLowerCase());
      if (fs.existsSync(path.join(dir, '.git'))) {
        cache.set(dir.toLowerCase(), dir);
        break;
      }
      const parent = path.dirname(dir);
      if (parent === dir) {
        dir = null;
        break;
      }
      dir = parent;
    }
    const repo = dir ? cache.get(dir.toLowerCase()) : null;
    for (const v of visited) cache.set(v, repo);
    return repo;
  }

  /** The repo (or project) owning the first path that lies in one, or null. */
  return function ownerOf(paths) {
    for (const p of paths) {
      const repo = repoFor(p);
      if (!repo) continue;
      const project = catalog.findByPath(repo);
      return { name: project?.name || path.basename(repo), path: repo, remote: readOriginRemote(repo) };
    }
    return null;
  };
}
