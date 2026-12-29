import fs from 'node:fs';
import path from 'node:path';
import { normalizeRemote } from '../projects/git-remote.js';
import { parseFrontmatter } from './frontmatter.js';

function markdownFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return markdownFiles(full);
    return entry.name.endsWith('.md') ? [full] : [];
  });
}

function toEntry(file) {
  const { meta, body } = parseFrontmatter(fs.readFileSync(file, 'utf8'));
  return {
    file,
    title: meta.title || path.basename(file, '.md'),
    summary: meta.summary || '',
    remote: normalizeRemote(meta.remote),
    pathSuffix: meta.path ? meta.path.replace(/\\/g, '/').toLowerCase() : null,
    workspace: normalizeRemote(meta.workspace),
    owner: normalizeRemote(meta.owner),
    global: meta.scope === 'all',
    body,
  };
}

export function loadContextLibrary(dir) {
  const entries = markdownFiles(dir).map(toEntry);
  const globals = entries.filter((e) => e.global);
  const repos = entries.filter((e) => !e.workspace && !e.global);
  const workspaces = entries.filter((e) => e.workspace && !e.global);

  return {
    /** Contexts with `scope: all`, given to every session. */
    globalContexts: () => globals.map(({ title, body }) => ({ title, body })),

    repoContext(project) {
      const projectPath = project.path.replace(/\\/g, '/').toLowerCase();
      const byPath = repos.find((e) => e.pathSuffix && projectPath.endsWith(e.pathSuffix));
      if (byPath) return byPath;
      return repos.find((e) => !e.pathSuffix && e.remote && e.remote === project.remote) || null;
    },

    /** The workspace of the project's remote owner, or of the `owner` its context names when it has no remote. */
    workspaceContext(project) {
      const remote = project.remote || this.repoContext(project)?.owner;
      if (!remote) return null;
      return workspaces.find((e) => remote === e.workspace || remote.startsWith(e.workspace + '/')) || null;
    },
  };
}
