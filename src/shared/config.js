import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { paths } from './paths.js';

const defaults = {
  hub: { enabled: false, host: '127.0.0.1', port: 7878, passwordHash: null, sessionSecret: null, agentToken: null, relays: [], totpSecret: null, approvedMachines: [], machineKeys: {}, webMfa: true, demoHostname: null, allowNetworkHost: false },
  agent: { enabled: false, hubUrl: 'http://127.0.0.1:7878', token: null, machineName: os.hostname(), roots: [], permissionMode: 'default', chrome: false, machineKey: null },
  tunnel: { enabled: false, name: 'remote-session-hub', hostname: null, cloudflared: null },
  scheduler: { enabled: false, retryMinutes: 15, model: 'haiku', cwd: null, prompt: "hi, reply with 'starting session'", resetTimes: [], timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone },
  sessionCleanup: { enabled: false, at: '04:00', idleDays: 7, keep: [] },
  gate: { patterns: null },
};

export function loadConfig() {
  const stored = fs.existsSync(paths.config) ? JSON.parse(fs.readFileSync(paths.config, 'utf8')) : {};
  return {
    hub: { ...defaults.hub, ...stored.hub },
    agent: { ...defaults.agent, ...stored.agent },
    tunnel: { ...defaults.tunnel, ...stored.tunnel },
    scheduler: { ...defaults.scheduler, ...stored.scheduler },
    sessionCleanup: { ...defaults.sessionCleanup, ...stored.sessionCleanup },
    gate: { ...defaults.gate, ...stored.gate },
  };
}

export function saveConfig(config) {
  fs.mkdirSync(path.dirname(paths.config), { recursive: true });
  fs.writeFileSync(paths.config, JSON.stringify(config, null, 2) + '\n', { mode: 0o600 });
}
