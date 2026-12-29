import assert from 'node:assert/strict';
import { test } from 'node:test';
import { composeCapabilities, mcpServersFor } from '../src/agent/context/capabilities.js';

const claudeJson = {
  mcpServers: { 'windows-mcp': { command: 'uv', env: { WINDOWS_MCP_ALLOWED_APPS: 'broker.exe=Broker Desk|Broker,Spotify.exe', WINDOWS_MCP_EXCLUDE_TOOLS: 'PowerShell,Registry', SECRET: 'x' } } },
  projects: { 'D:/Work/studio': { mcpServers: { studio: { command: 'studio-mcp' } } }, 'D:/Other': { mcpServers: { other: {} } } },
};

test('collects user, local and project-scoped servers for the folder', () => {
  const { servers } = mcpServersFor('D:\\Work\\Studio', { claudeJson, projectMcp: { mcpServers: { db: {} } } });
  assert.deepEqual(servers.map((s) => s.name), ['windows-mcp', 'studio', 'db']);
});

test('describes the windows-mcp allowlist without leaking other env values', () => {
  const text = composeCapabilities('D:/Elsewhere', { chrome: false, sources: mcpServersFor('D:/Elsewhere', { claudeJson, projectMcp: null }) });
  assert.match(text, /allowed apps: broker\.exe, Spotify\.exe; tools removed: PowerShell,Registry/);
  assert.match(text, /Claude in Chrome: not enabled/);
  assert.match(text, /Never edit these settings yourself/);
  assert.doesNotMatch(text, /SECRET|studio/);
});

test('an unrestricted windows-mcp and no servers are both stated', () => {
  const open = composeCapabilities('D:/x', { sources: { servers: [{ name: 'windows-mcp', spec: {}, source: 'user' }] } });
  assert.match(open, /any app \(no allowlist\)/);
  assert.match(composeCapabilities('D:/x', { sources: { servers: [] } }), /No MCP servers are configured/);
});
