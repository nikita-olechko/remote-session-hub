import fs from 'node:fs';
import path from 'node:path';

const SKIP_DIRS = new Set(['node_modules', 'dist', 'build', 'vendor', 'target', '__pycache__', 'venv']);
const MAX_FOLDERS = 500;

export const isRepo = (dir) => fs.existsSync(path.join(dir, '.git'));

/** Visible subfolders of `dir`, each marked when it is a git repo. */
export function listSubfolders(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('.') && !SKIP_DIRS.has(d.name))
    .map((d) => ({ name: d.name, repo: isRepo(path.join(dir, d.name)) }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
    .slice(0, MAX_FOLDERS);
}
