import os from 'node:os';
import { connectorVersion } from '../shared/version.js';
import { mcpServersFor } from './context/capabilities.js';
import { canTypeInto } from './launch/console-input.js';

/** What this machine offers sessions, reported to the hub so work can be routed to it. */
export function machineInfo(config) {
  let servers = [];
  try {
    servers = mcpServersFor(os.homedir()).servers;
  } catch {
    servers = [];
  }
  const windows = servers.find((s) => s.name === 'windows-mcp');
  const apps = windows?.spec.env?.WINDOWS_MCP_ALLOWED_APPS;
  return {
    version: connectorVersion(),
    platform: process.platform,
    canType: process.platform === 'win32' || canTypeInto(process.pid),
    chrome: config.chrome !== false,
    mcp: [...new Set(servers.map((s) => s.name))],
    apps: apps ? apps.split(',').map((a) => a.split('=')[0].trim()).filter(Boolean) : [],
  };
}
