import path from 'node:path';
import { paths } from '../../shared/paths.js';

const slash = (p) => p.split(path.sep).join('/');

/** Tells a session to keep the connector's context files current, since every later session starts from them. */
export function composeContextMaintenance(contextsDir = paths.contexts) {
  const dir = slash(contextsDir);
  return [
    '## Keeping context current',
    `The project, workspace and general context above comes from markdown files in \`${dir}\` (\`SESSION_HUB_CONTEXTS\` overrides the folder). Every session is allowed and encouraged to add and correct them as it learns things a later session would need: where things live, how a system works, decisions and rules the user gave, gotchas, and anything above that turned out wrong or stale.`,
    `- Per-repo files are matched by \`remote:\` (or \`path:\` for folders without one) in their frontmatter; \`_workspace.md\` applies to every repo of a GitHub owner; files with \`scope: all\` (such as \`_preferences.md\`) reach every session, so working preferences that apply everywhere go there. Edit the file that matches; create one for a project that has none.`,
    '- Keep them short, factual and current: replace what changed rather than appending history, and leave out secrets, passwords and anything only one conversation needs.',
    `- If that folder is a git repo, pull before editing and commit and push after. New sessions pick the change up; running ones keep what they started with.`,
    '- An `origin` at `https://category.invalid/label/<name>.git` is only a label that gives the folder a category in the Claude apps; a label-only repo also ignores every file. Never push there. To publish the folder, remove that origin (and the "Label-only repo" lines in `.git/info/exclude`) first.',
  ].join('\n');
}
