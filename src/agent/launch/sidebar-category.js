import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import { isLabelUrl, LABEL_HOST } from '../projects/git-remote.js';

// The Claude apps group sessions by the last path part of the folder's `origin` URL and list
// folders without one under "No folder"; the URL needs an owner and a repo part. A .invalid host never
// resolves, so nothing can be pushed there.
const EXCLUDE_MARK = '# Label-only repo: tracks nothing';

export { isLabelUrl };
export const labelUrl = (category) => `https://${LABEL_HOST}/label/${slug(category)}.git`;

function slug(category) {
  return String(category).trim().replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'session';
}

function git(cwd, args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true }).trim();
}

function tryGit(cwd, args) {
  try { return git(cwd, args); } catch { return null; }
}

/**
 * Makes sure sessions started in `dir` get a category in the Claude apps. A folder inside a repo
 * with an origin is left alone; a repo without one gets a label origin; a plain folder becomes a
 * repo that ignores every file, with a label origin.
 */
export function ensureSidebarCategory(dir, category) {
  if (tryGit(dir, ['--version']) === null) return 'no-git';
  const top = tryGit(dir, ['rev-parse', '--show-toplevel']);
  const origin = top && tryGit(top, ['remote', 'get-url', 'origin']);
  if (origin && isLabelUrl(origin) && origin !== labelUrl(category)) {
    git(top, ['remote', 'set-url', 'origin', labelUrl(category)]);
    return 'relabelled';
  }
  if (origin) return 'has-origin';

  let repo = top;
  if (!repo) {
    git(dir, ['init', '-q']);
    fs.appendFileSync(path.join(dir, '.git', 'info', 'exclude'), `\n${EXCLUDE_MARK}\n*\n`);
    repo = dir;
  }
  git(repo, ['remote', 'add', 'origin', labelUrl(category)]);
  return top ? 'labelled' : 'created';
}

/** Removes a label origin and the ignore-everything rule, so the folder can get a real remote. */
export function clearSidebarLabel(dir) {
  const top = tryGit(dir, ['rev-parse', '--show-toplevel']);
  const url = top && tryGit(top, ['remote', 'get-url', 'origin']);
  if (!url || !isLabelUrl(url)) return false;
  git(top, ['remote', 'remove', 'origin']);
  const exclude = path.join(top, '.git', 'info', 'exclude');
  if (fs.existsSync(exclude)) {
    fs.writeFileSync(exclude, fs.readFileSync(exclude, 'utf8').replace(`\n${EXCLUDE_MARK}\n*\n`, ''));
  }
  return true;
}
