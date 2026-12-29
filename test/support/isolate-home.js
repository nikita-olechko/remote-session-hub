// Preloaded into every test process so tests never touch the live ~/.remote-session-hub.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

if (!process.env.SESSION_HUB_TEST_HOME) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-test-'));
  process.env.SESSION_HUB_TEST_HOME = home;
  process.on('exit', () => fs.rmSync(home, { recursive: true, force: true }));
}
process.env.SESSION_HUB_HOME = process.env.SESSION_HUB_TEST_HOME;
