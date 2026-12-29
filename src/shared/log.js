import fs from 'node:fs';
import path from 'node:path';
import { paths } from './paths.js';

const MAX_LOG_BYTES = 5 * 1024 * 1024;

function logFile() {
  fs.mkdirSync(paths.logs, { recursive: true });
  const file = path.join(paths.logs, 'connector.log');
  if (fs.existsSync(file) && fs.statSync(file).size > MAX_LOG_BYTES) {
    fs.renameSync(file, file + '.1');
  }
  return file;
}

export function createLogger(scope) {
  const write = (level, message) => {
    const line = `${new Date().toISOString()} ${level} [${scope}] ${message}`;
    console.log(line);
    try {
      fs.appendFileSync(logFile(), line + '\n');
    } catch {
      // Logging must never take the process down
    }
  };
  return {
    info: (message) => write('INFO', message),
    warn: (message) => write('WARN', message),
    error: (message) => write('ERROR', message),
  };
}
