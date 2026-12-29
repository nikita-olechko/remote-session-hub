import { parseArgs } from './args.js';
import addRelay from './commands/add-relay.js';
import cleanSessions from './commands/clean-sessions.js';
import closeSession from './commands/close-session.js';
import initAgent from './commands/init-agent.js';
import initHub from './commands/init-hub.js';
import initMfa from './commands/init-mfa.js';
import initTunnel from './commands/init-tunnel.js';
import installHook from './commands/install-hook.js';
import installStartup from './commands/install-startup.js';
import message from './commands/message.js';
import ping from './commands/ping.js';
import projects from './commands/projects.js';
import restartSessions from './commands/restart-sessions.js';
import scheduler from './commands/scheduler.js';
import setGuestPassword from './commands/set-guest-password.js';
import setPassword from './commands/set-password.js';
import status from './commands/status.js';
import schedule from './commands/schedule.js';
import task from './commands/task.js';

const commands = {
  'add-relay': [addRelay, '<name> --project <name> [--project ...]   Issue a token another app uses to message those projects\' sessions'],
  'close-session': [closeSession, 'End the Claude session this runs in (support sessions close themselves when done)'],
  'clean-sessions': [cleanSessions, '[--dry-run]   Archive idle Claude Code sessions unused for a week (or whose folder is gone)'],
  'init-hub': [initHub, '[--password <pw>] [--port <n>]   Enable the hub and web UI on this machine'],
  'init-tunnel': [initTunnel, '[--hostname <host>] [--name <tunnel>]   Expose the hub through a Cloudflare tunnel'],
  'init-agent': [initAgent, '--root [<label>=]<dir> [--root ...] [--hub-url <url>] [--token <t>] [--machine-name <n>] [--permission-mode <mode>] [--totp <code>]'],
  'init-mfa': [initMfa, 'Require an authenticator code (TOTP) for new machines joining this hub'],
  'install-hook': [installHook, 'Add the SessionStart hook that injects project context'],
  'install-startup': [installStartup, '[--start]   Run the connector at login'],
  message: [message, '<project> "<text>" [--new] [--wait <s>]   Hand a message to a project\'s session (pinged first; a support session is started if none can take it) and confirm it arrived'],
  projects: [projects, '[--sessions]   List every machine\'s projects (and running sessions) to find where work belongs'],
  ping: [ping, '<project> [--ref <hand-off ref>]   Show whether a project\'s session is running and whether a hand-off reached it'],
  'restart-sessions': [restartSessions, 'Reopen connector sessions whose terminal died, continuing their last conversation'],
  scheduler: [scheduler, '<on|off> [--retry <minutes>] [--model <model>] [--cwd <dir>] [--resets <HH:MM,...|none>] [--tz <zone>]   Start a usage window as each one resets, aligned to fixed reset times'],
  'set-guest-password': [setGuestPassword, '<password> [--add] | --off   Set or add a view-only guest password (redacted real data)'],
  'set-password': [setPassword, '<password>   Change the web password'],
  status: [status, 'Show configuration and discovered projects'],
  schedule: [schedule, '<project> "<ISO time or +<n>h>" "<prompt>" [--effort <level>] [--label <text>]   Start a session in a project with a prompt at a set time'],
  task: [task, 'add "<2-5 words>" | done <id> | list [--all]   Log this session\'s tasks for the Tasks page'],
};

const [name, ...rest] = process.argv.slice(2);
const entry = commands[name];

if (!entry) {
  console.log('Usage: npm run cli -- <command>\n');
  for (const [command, [, help]] of Object.entries(commands)) console.log(`  ${command.padEnd(16)} ${help}`);
  process.exit(name && name !== 'help' ? 1 : 0);
}

try {
  await entry[0](parseArgs(rest));
} catch (error) {
  console.error(`Error: ${error.message}`);
  process.exit(1);
}
