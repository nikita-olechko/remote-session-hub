import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadConfig, saveConfig } from '../../shared/config.js';
import { paths } from '../../shared/paths.js';
import { cloudflaredPath } from '../../tunnel/index.js';

function findTunnel(binary, name) {
  const tunnels = JSON.parse(execFileSync(binary, ['tunnel', 'list', '--output', 'json'], { encoding: 'utf8' }));
  return tunnels.find((t) => t.name === name) || null;
}

export default function initTunnel({ flags }) {
  const config = loadConfig();
  const tunnel = { ...config.tunnel, enabled: true };
  if (flags.hostname) tunnel.hostname = flags.hostname;
  if (flags.name) tunnel.name = flags.name;
  if (!tunnel.hostname) throw new Error('Usage: init-tunnel --hostname <host name on your Cloudflare domain> [--name <tunnel>]');
  const binary = cloudflaredPath(tunnel);

  let existing = findTunnel(binary, tunnel.name);
  if (!existing) {
    execFileSync(binary, ['tunnel', 'create', tunnel.name], { stdio: 'inherit' });
    existing = findTunnel(binary, tunnel.name);
  }
  execFileSync(binary, ['tunnel', 'route', 'dns', tunnel.name, tunnel.hostname], { stdio: 'inherit' });

  const credentials = path.join(os.homedir(), '.cloudflared', `${existing.id}.json`);
  if (!fs.existsSync(credentials)) throw new Error(`Missing tunnel credentials: ${credentials}`);
  fs.writeFileSync(paths.tunnelConfig, [
    `tunnel: ${existing.id}`,
    `credentials-file: ${credentials}`,
    'ingress:',
    `  - hostname: ${tunnel.hostname}`,
    `    service: http://127.0.0.1:${config.hub.port}`,
    '  - service: http_status:404',
    '',
  ].join('\n'));

  config.tunnel = tunnel;
  saveConfig(config);
  console.log(`Tunnel ${tunnel.name} (${existing.id}) -> https://${tunnel.hostname}`);
}
