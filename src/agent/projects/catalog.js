import path from 'node:path';
import { paths } from '../../shared/paths.js';
import { loadContextLibrary } from '../context/library.js';
import { readmeExcerpt, summarize } from '../context/readme-fallback.js';
import { scanRoots, toProject } from './scanner.js';

function describe(project, library) {
  const repo = library.repoContext(project);
  const workspace = library.workspaceContext(project);
  const readme = repo ? null : readmeExcerpt(project.path);
  return {
    ...project,
    summary: repo?.summary || (readme ? summarize(readme) : ''),
    curated: Boolean(repo),
    repoContext: repo?.body || null,
    workspaceContext: workspace ? { title: workspace.title, body: workspace.body } : null,
    globalContexts: library.globalContexts(),
    readme,
  };
}

export function createCatalog(roots) {
  let projects = new Map();

  return {
    refresh() {
      const library = loadContextLibrary(paths.contexts);
      projects = new Map(scanRoots(roots).map((p) => [p.id, describe(p, library)]));
      return projects.size;
    },

    get: (id) => projects.get(id) || null,

    findByPath(dir) {
      const target = path.resolve(dir).toLowerCase();
      return [...projects.values()].find((p) => path.resolve(p.path).toLowerCase() === target) || null;
    },

    /** A launchable project for any folder under a root, scanned or not. */
    describeFolder(root, dir) {
      return this.findByPath(dir) || describe(toProject(root, dir), loadContextLibrary(paths.contexts));
    },

    publicList() {
      return [...projects.values()].map(({ id, name, category, group, relativePath, summary, curated }) => ({
        id, name, category, group, relativePath, summary, curated,
      }));
    },
  };
}
