#!/usr/bin/env node
// SessionStart hook: injects the project context file named by SESSION_HUB_CONTEXT, if any,
// followed by the tools this session can reach, and any messages the hub holds for the session.
import { projectDirOf } from '../support/role.js';
import fs from 'node:fs';
import path from 'node:path';
import { composeCapabilities } from '../context/capabilities.js';
import { loadConfig } from '../../shared/config.js';
import { answer, readHookInput, takeInbox } from './input.js';

const file = process.env.SESSION_HUB_CONTEXT;

function capabilities() {
  try {
    const flag = process.env.SESSION_HUB_CHROME;
    return composeCapabilities(projectDirOf(process.cwd()), { chrome: flag ? flag === '1' : loadConfig().agent.chrome });
  } catch {
    return '';
  }
}

try {
  const input = await readHookInput();
  const hasContext = Boolean(file && fs.existsSync(file));
  const held = await takeInbox(input.session_id || process.env.CLAUDE_CODE_SESSION_ID, 'session-start');
  const context = [hasContext && fs.readFileSync(file, 'utf8').trimEnd(), hasContext && capabilities(), held].filter(Boolean).join('\n\n');
  if (context) {
    answer({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: context } });
    if (hasContext) {
      const logFile = path.join(path.dirname(file), '..', 'logs', 'hook.log');
      fs.appendFileSync(logFile, `${new Date().toISOString()} injected ${path.basename(file)} in ${process.cwd()}${held ? ' with held messages' : ''}\n`);
    }
  }
} catch {
  // Never block a session from starting
}
process.exit(0);
