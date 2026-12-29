import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createLogger } from '../shared/log.js';
import { paths } from '../shared/paths.js';

const log = createLogger('tunnel');
const RESTART_DELAY_MS = 5000;

export function cloudflaredPath(config) {
  const bundled = path.join(paths.bin, process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared');
  return config.cloudflared || (fs.existsSync(bundled) ? bundled : 'cloudflared');
}

export function startTunnel(config) {
  if (!fs.existsSync(paths.tunnelConfig)) throw new Error('Tunnel is not configured; run: npm run cli -- init-tunnel');
  const binary = cloudflaredPath(config);
  let child = null;
  let stopping = false;

  const launch = () => {
    child = spawn(binary, ['tunnel', '--no-autoupdate', '--config', paths.tunnelConfig, 'run', config.name], {
      stdio: ['ignore', 'ignore', 'pipe'],
      windowsHide: true,
    });
    child.stderr.on('data', (chunk) => {
      for (const line of chunk.toString().split(/\r?\n/)) {
        if (/\b(ERR|WRN)\b|Registered tunnel connection/.test(line)) log.info(line.trim());
      }
    });
    child.on('error', (error) => log.error(`cloudflared failed to start: ${error.message}`));
    child.on('exit', (code) => {
      if (stopping) return;
      log.warn(`cloudflared exited (${code}); restarting in ${RESTART_DELAY_MS / 1000}s`);
      setTimeout(launch, RESTART_DELAY_MS);
    });
    log.info(`cloudflared started for ${config.hostname}`);
  };

  launch();
  return {
    stop() {
      stopping = true;
      child?.kill();
    },
  };
}
