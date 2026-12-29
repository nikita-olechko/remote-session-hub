import path from 'node:path';

/**
 * Config entry: a path string or { path, label, single, name }; `single` makes the folder itself one
 * project, listed as `name` when given instead of the folder's own name.
 */
export function normalizeRoot(entry) {
  const root = typeof entry === 'string' ? { path: entry } : entry;
  return { path: path.resolve(root.path), label: root.label || null, single: Boolean(root.single), ...(root.name && { name: root.name }) };
}

/** CLI form: "<dir>" or "<label>=<dir>". */
export function parseRootSpec(spec) {
  const match = spec.match(/^([^=\\/:]+)=(.+)$/);
  return match ? normalizeRoot({ label: match[1].trim(), path: match[2] }) : normalizeRoot(spec);
}

/** Like a root spec, but the folder is listed as a single project instead of being scanned for repos. */
export const parseFolderSpec = (spec) => ({ ...parseRootSpec(spec), single: true });

/** Shape stored in config.json. */
export function serializeRoot({ path: dir, label, single, name }) {
  if (!label && !single) return dir;
  return { ...(label && { label }), path: dir, ...(single && { single }), ...(single && name && { name }) };
}

export function describeRoot(root) {
  const { path: dir, label, single } = normalizeRoot(root);
  return (label ? `${label}: ${dir}` : dir) + (single ? ' (single project)' : '');
}

/** Top-level heading for every repo under a root. */
export const categoryName = (root) => root.label || path.basename(root.path);

/** Subfolder between the root and the repo; empty for repos directly in the root. */
export const groupName = (relativeDir) => (relativeDir === '.' ? '' : relativeDir);
