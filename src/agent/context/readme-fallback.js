import fs from 'node:fs';
import path from 'node:path';

const README_NAMES = ['README.md', 'readme.md', 'Readme.md', 'README.MD', 'README'];
const EXCERPT_CHARS = 3000;

function decode(buffer) {
  if (buffer[0] === 0xff && buffer[1] === 0xfe) return buffer.toString('utf16le').slice(1);
  return buffer.toString('utf8').replace(/^﻿/, '');
}

export function readmeExcerpt(repoDir) {
  const name = README_NAMES.find((n) => fs.existsSync(path.join(repoDir, n)));
  if (!name) return null;
  const text = decode(fs.readFileSync(path.join(repoDir, name))).trim();
  return text ? text.slice(0, EXCERPT_CHARS) : null;
}

export function summarize(markdown) {
  const paragraph = markdown
    .split(/\r?\n\s*\r?\n/)
    .map((p) => p.trim())
    .find((p) => p && !/^(#|<|!\[|```|\||-{3})/.test(p));
  if (!paragraph) return '';
  const flat = paragraph.replace(/\s+/g, ' ').replace(/[*_`]/g, '');
  return flat.length > 160 ? flat.slice(0, 157) + '...' : flat;
}
