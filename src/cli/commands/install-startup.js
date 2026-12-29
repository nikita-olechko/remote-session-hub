import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { paths, repoRoot } from '../../shared/paths.js';

const MAIN = path.join(repoRoot, 'src', 'main.js');
const LAUNCHD_LABEL = 'io.github.remote-session-hub';

const TRAY_DIR = path.join(repoRoot, 'src', 'tray', 'windows');
const LEGACY_STARTUP_SCRIPT = path.join(process.env.APPDATA || '', 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup', 'remote-session-hub.vbs');

/** Installs the tray app's Start menu and Startup shortcuts; returns their paths. */
function windowsTrayShortcuts({ startup }) {
  fs.rmSync(LEGACY_STARTUP_SCRIPT, { force: true });
  const args = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(TRAY_DIR, 'install.ps1')];
  if (!startup) args.push('-NoStartup');
  const result = spawnSync('powershell.exe', args, { encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`Shortcut install failed: ${result.stderr || result.stdout}`);
  return result.stdout.trim().split(/\r?\n/);
}

function macLaunchAgent() {
  const file = path.join(os.homedir(), 'Library', 'LaunchAgents', `${LAUNCHD_LABEL}.plist`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${LAUNCHD_LABEL}</string>
  <key>ProgramArguments</key><array><string>${process.execPath}</string><string>${MAIN}</string></array>
  <key>EnvironmentVariables</key><dict><key>PATH</key><string>${process.env.PATH}</string></dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><dict><key>SuccessfulExit</key><false/></dict>
  <key>StandardOutPath</key><string>${path.join(paths.logs, 'launchd.log')}</string>
  <key>StandardErrorPath</key><string>${path.join(paths.logs, 'launchd.log')}</string>
</dict>
</plist>
`);
  return file;
}

export default function installStartup({ flags }) {
  fs.mkdirSync(paths.logs, { recursive: true });
  if (process.platform === 'win32') {
    const shortcuts = windowsTrayShortcuts({ startup: !flags['no-startup'] });
    console.log(`Shortcuts:\n  ${shortcuts.join('\n  ')}`);
    if (flags.start) {
      spawn('wscript.exe', [path.join(TRAY_DIR, 'launch.vbs')], { detached: true, stdio: 'ignore' }).unref();
      console.log('Tray app started; look for the Remote Session Hub icon in the notification area.');
    }
  } else if (process.platform === 'darwin') {
    const file = macLaunchAgent();
    spawn('launchctl', ['load', '-w', file], { stdio: 'inherit' });
    console.log(`LaunchAgent installed at ${file}`);
  } else {
    throw new Error(`Run "node ${MAIN}" from your session startup (e.g. a systemd user service)`);
  }
}
