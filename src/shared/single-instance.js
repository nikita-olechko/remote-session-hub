import fs from 'node:fs';
import { paths } from './paths.js';

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
}

export function acquireLock() {
  if (fs.existsSync(paths.lock)) {
    const pid = Number(fs.readFileSync(paths.lock, 'utf8'));
    if (pid && pid !== process.pid && isAlive(pid)) return false;
  }
  fs.writeFileSync(paths.lock, String(process.pid));
  const release = () => {
    try {
      if (Number(fs.readFileSync(paths.lock, 'utf8')) === process.pid) fs.rmSync(paths.lock);
    } catch {
      // Already gone
    }
  };
  process.on('exit', release);
  return true;
}
