import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readOriginRemote } from '../projects/git-remote.js';
import { clearSidebarLabel } from '../launch/sidebar-category.js';
import { isRepo } from './list.js';

const run = promisify(execFile);
const TIMEOUT_MS = 30_000;
const REPO_NAME = /^[A-Za-z0-9._-]{1,100}$/;

export const isValidRepoName = (name) => typeof name === 'string' && REPO_NAME.test(name) && name !== '.' && name !== '..';

const exec = (cmd, args, cwd) => run(cmd, args, { cwd, timeout: TIMEOUT_MS, windowsHide: true })
  .catch((error) => { throw new Error((error.stderr || error.message).trim().split(/\r?\n/).pop()); });

/** Makes `dir` a git repo with a new repository on the signed-in GitHub account as its origin; returns its URL. */
export async function createGithubRepo(dir, { name, visibility }) {
  if (!isValidRepoName(name)) throw new Error(`"${name}" is not a valid repository name`);
  if (readOriginRemote(dir)) throw new Error('The folder already has an origin remote');
  clearSidebarLabel(dir);
  if (!isRepo(dir)) await exec('git', ['init', '-b', 'main'], dir);
  const { stdout } = await exec('gh', ['repo', 'create', name, visibility === 'public' ? '--public' : '--private', '--source', '.', '--remote', 'origin'], dir);
  return stdout.match(/https:\/\/github\.com\/\S+/)?.[0] || name;
}
