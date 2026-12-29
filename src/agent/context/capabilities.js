import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const readJson = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
};

const samePath = (a, b) => path.resolve(a).replace(/\\/g, '/').toLowerCase() === path.resolve(b).replace(/\\/g, '/').toLowerCase();

/** MCP servers a session in `cwd` gets, with where each one is configured. */
export function mcpServersFor(cwd, { claudeJson = readJson(path.join(os.homedir(), '.claude.json')), projectMcp = readJson(path.join(cwd, '.mcp.json')) } = {}) {
  const servers = [];
  const add = (entries, source) => {
    for (const [name, spec] of Object.entries(entries || {})) servers.push({ name, spec: spec || {}, source });
  };
  add(claudeJson?.mcpServers, '`mcpServers` in `~/.claude.json` (user scope)');
  const project = Object.entries(claudeJson?.projects || {}).find(([dir]) => samePath(dir, cwd))?.[1];
  add(project?.mcpServers, `\`projects["${cwd.replace(/\\/g, '/')}"].mcpServers\` in \`~/.claude.json\` (local scope)`);
  add(projectMcp?.mcpServers, '`.mcp.json` in this folder (project scope)');
  return { servers };
}

function describeWindowsMcp(env = {}) {
  const apps = env.WINDOWS_MCP_ALLOWED_APPS;
  const excluded = env.WINDOWS_MCP_EXCLUDE_TOOLS;
  return [
    apps ? `allowed apps: ${apps.split(',').map((a) => a.split('=')[0].trim()).join(', ')}` : 'any app (no allowlist)',
    excluded ? `tools removed: ${excluded}` : null,
  ].filter(Boolean).join('; ');
}

/** Markdown section telling a session which tools it has and where their limits are set. */
export function composeCapabilities(cwd, { chrome = true, sources } = {}) {
  const { servers } = sources || mcpServersFor(cwd);
  const lines = servers.map(({ name, spec, source }) => {
    const restriction = name === 'windows-mcp' ? ` — ${describeWindowsMcp(spec.env)} (\`env\` of this entry)` : '';
    return `- \`${name}\`: configured in ${source}${restriction}`;
  });
  const chromeLine = chrome
    ? '- Claude in Chrome: started with `--chrome`; it uses the user\'s Chrome profile, so check a site is signed in before relying on it and ask the user to sign in if not.'
    : '- Claude in Chrome: not enabled for this session.';

  return [
    '## Tools and their limits',
    'What this session can reach (as configured when it started; a server can still fail to connect):',
    ...(lines.length ? lines : ['- No MCP servers are configured for this folder.']),
    chromeLine,
    'Changes to these settings take effect only after the user reconnects the server (`/mcp` → reconnect) or restarts the session. ' +
      'Tell the user up front when a task needs a tool or app outside these limits, and say which file and key to change. ' +
      'Never edit these settings yourself to widen your own access.',
  ].join('\n');
}
