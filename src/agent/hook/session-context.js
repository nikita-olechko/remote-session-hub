#!/usr/bin/env node
// SessionStart hook: injects the project context file named by SESSION_HUB_CONTEXT, if any,
// followed by the tools this session can reach and where their limits are configured.
import fs from 'node:fs';
import path from 'node:path';
import { composeCapabilities } from '../context/capabilities.js';
import { loadConfig } from '../../shared/config.js';

const file = process.env.SESSION_HUB_CONTEXT;

function capabilities() {
  try {
    const flag = process.env.SESSION_HUB_CHROME;
    return composeCapabilities(process.cwd(), { chrome: flag ? flag === '1' : loadConfig().agent.chrome });
  } catch {
    return '';
  }
}

try {
  if (file && fs.existsSync(file)) {
    const context = [fs.readFileSync(file, 'utf8').trimEnd(), capabilities()].filter(Boolean).join('\n\n');
    process.stdout.write(JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'SessionStart',
        additionalContext: context,
      },
    }));
    const logFile = path.join(path.dirname(file), '..', 'logs', 'hook.log');
    fs.appendFileSync(logFile, `${new Date().toISOString()} injected ${path.basename(file)} in ${process.cwd()}\n`);
  }
} catch {
  // Never block a session from starting
}
process.exit(0);
