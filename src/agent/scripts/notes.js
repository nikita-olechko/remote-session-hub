import fs from 'node:fs';
import path from 'node:path';
import { parseFrontmatter } from '../context/frontmatter.js';

function toNote(file) {
  const { meta } = parseFrontmatter(fs.readFileSync(file, 'utf8'));
  try {
    return {
      match: new RegExp(meta.match, 'i'),
      summary: meta.summary || '',
      touches: (meta.touches || '').split(';').map((t) => t.trim()).filter(Boolean),
    };
  } catch {
    return null;
  }
}

/**
 * Curated descriptions of scripts, one Markdown file each, whose `match` regex is tested against
 * "<name> <command>". The first matching note wins.
 */
export function loadScriptNotes(dir) {
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort() : [];
  const notes = files.map((f) => toNote(path.join(dir, f))).filter((n) => n?.match.source !== '(?:)');
  return (name, command) => notes.find((n) => n.match.test(`${name} ${command || ''}`)) || null;
}
