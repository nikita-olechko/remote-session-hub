import fs from 'node:fs';
import path from 'node:path';

// Host of the label-only origins the agent adds so the Claude apps give a folder a category.
export const LABEL_HOST = 'category.invalid';
export const isLabelUrl = (url) => String(url).includes(`://${LABEL_HOST}/`);

export function normalizeRemote(url) {
  if (!url) return null;
  return url.trim()
    .replace(/^[a-z+]+:\/\//i, '')
    .replace(/^[^@/]+@/, '')
    .replace(/^([^/:]+):(?!\d)/, '$1/')
    .replace(/\.git$/i, '')
    .replace(/\/+$/, '')
    .toLowerCase();
}

export function readOriginRemote(repoDir) {
  const configFile = path.join(repoDir, '.git', 'config');
  if (!fs.existsSync(configFile)) return null;
  const lines = fs.readFileSync(configFile, 'utf8').split(/\r?\n/);
  let inOrigin = false;
  for (const line of lines) {
    const section = line.match(/^\s*\[(.+)\]\s*$/);
    if (section) {
      inOrigin = section[1].trim() === 'remote "origin"';
      continue;
    }
    const url = inOrigin && line.match(/^\s*url\s*=\s*(.+)$/);
    if (url) return isLabelUrl(url[1]) ? null : normalizeRemote(url[1]);
  }
  return null;
}
