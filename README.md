# Remote Session Hub

Start and coordinate [Claude Code](https://code.claude.com) sessions on your own machines from one
web page. Pick a machine and a project, and that machine opens a terminal running
`claude --remote-control` in the project folder. You then work with the session from the Claude
app or claude.ai/code, on any device.

Sessions can also hand work to each other, track their tasks on a shared page, and start
"support" sessions that report back to the session that asked for them.

> **Unofficial.** This project is not made, endorsed or supported by Anthropic. "Claude" and
> "Claude Code" are trademarks of Anthropic.

> **Read [Security](#security) before you expose a hub.** Anyone who can sign in can start
> Claude Code sessions on your machines, and Claude Code can run commands there.

## How it works

```
 browser / phone ──HTTPS──▶ Cloudflare tunnel ──▶ hub (web UI, machine registry)  ◀── agents poll over HTTPS
                                                         │
                                       ┌─────────────────┼──────────────────┐
                                    agent (desktop)   agent (laptop)    agent (phone, Termux)
                                       │
                                       └─ terminal ─ claude --remote-control "<project>"
                                                          ▲
                              Claude app / claude.ai/code ┘
```

- **Hub** (`src/hub`): the web UI, password and authenticator sign-in, and a registry that agents
  long-poll for commands. It listens on `127.0.0.1` and is reached through a tunnel.
- **Tunnel** (`src/tunnel`): runs `cloudflared` for a named Cloudflare tunnel, so nothing listens
  on a public port.
- **Agent** (`src/agent`): runs on each machine, finds the git repos under the folders you list,
  opens terminals and gives each session a context file that describes its project.
- **SessionStart hook** (`src/agent/hook`): injects that context into the session.
- **Web UI** (`web/`): static, no build step.

The project has no runtime dependencies. One machine usually runs the hub, the tunnel and its own
agent in a single process; other machines run only an agent.

## Requirements

- Node.js 20 or later.
- Claude Code installed and signed in on every machine that runs sessions.
- For remote access: a domain on Cloudflare and `cloudflared`. Running the hub on your own network
  without a tunnel also works, but then you own HTTPS and exposure yourself.
- An authenticator app (TOTP), required by default for web sign-in.

## Platform support

| Platform | Hub | Agent: start sessions | Agent: type messages into running sessions | Run at login |
|---|---|---|---|---|
| Windows 10/11 | yes | yes (Windows Terminal or console) | yes | yes (tray app) |
| macOS | yes | yes (Terminal.app) | no | yes (launchd) |
| Linux | yes | yes (`x-terminal-emulator`) | no | manual (systemd unit or similar) |
| Android (Termux) | no | yes, with a separate Termux setup | no | manual |
| iPhone / iPad | no | no | no | n/a |

Where typing into a running session isn't supported, hand-offs start a new support session
instead (see [Hand-offs](#hand-offs-between-sessions)).

### Mobile

- **Web UI:** works in mobile Safari and Chrome. It's laid out for small screens and can be added
  to the home screen.
- **Working with sessions:** sessions use Claude Code Remote Control, so you open them in the
  Claude app on iOS or Android, or at claude.ai/code.
- **Phone as a machine:** an Android phone can run an agent under Termux. It then appears on the
  hub next to your computers, and its sessions can control the phone. iOS can't run an agent.

## Quick start

On the machine that will host the hub:

```bash
git clone https://github.com/<you>/remote-session-hub.git
cd remote-session-hub

npm run cli -- init-hub                      # prints a generated web password; keep it
npm run cli -- init-mfa                      # prints an authenticator secret; add it to your app
npm run cli -- init-tunnel --hostname hub.example.com   # needs `cloudflared tunnel login` first
npm run cli -- init-agent --root "Projects=~/code"
npm run cli -- install-hook                  # adds the SessionStart hook to ~/.claude/settings.json
npm start                                    # or: npm run cli -- install-startup --start
```

Open `https://hub.example.com`, sign in with the password and a code from your authenticator, pick
a project and start a session. It appears in the Claude app under the session's name.

Run `npm test` to check the install, and `npm run cli -- status` to see the configuration and the
projects the agent found.

### Adding another machine

On the hub machine, read `hub.agentToken` from `~/.remote-session-hub/config.json`. On the new
machine:

```bash
npm run cli -- init-agent --hub-url https://hub.example.com --token <agent token> \
  --root "Projects=~/code" --totp <current authenticator code>
npm run cli -- install-hook
npm start
```

The code is checked once. The hub then issues the machine its own key, and requests from machines
without one are refused.

## Configuration

Everything lives in `~/.remote-session-hub/config.json` (override the folder with
`SESSION_HUB_HOME`). Nothing secret is stored in the repo. See
[`examples/config.example.json`](examples/config.example.json) for every key.

The defaults are the safe choice; loosen them only on purpose:

| Key | Default | Meaning |
|---|---|---|
| `hub.webMfa` | `true` | Web sign-in needs the password and an authenticator code. The hub won't start without `init-mfa`. |
| `hub.host` | `127.0.0.1` | The hub won't start on another address unless `hub.allowNetworkHost` is `true`. |
| `hub.demoHostname` | `null` | Optional second host name that serves only the view-only guest login. |
| `agent.permissionMode` | `default` | Claude Code permission mode for new sessions. Sessions ask before running tools; you approve in the Claude app. `bypassPermissions` skips that, and `init-agent` warns you. |
| `agent.chrome` | `false` | Start sessions with Claude in Chrome. |
| `scheduler.enabled` | `false` | Start a short session at fixed times each day (see [Usage window scheduler](#usage-window-scheduler)). |
| `sessionCleanup.enabled` | `false` | Archive idle sessions nightly. |

### Project context

Each session starts with a description of its project. Descriptions are markdown files in
`~/.remote-session-hub/contexts/` (override with `SESSION_HUB_CONTEXTS`). Keep that folder in a
private git repo if you want history. The frontmatter decides where a file applies:

- `remote: github.com/you/repo`: that repository.
- `path: frontend/site`: a folder, matched by path suffix, for repos without a remote or several
  checkouts of one remote.
- `workspace: github.com/you` in `_workspace.md`: every repo of that owner.
- `scope: all`: every session, for preferences that apply everywhere.

Projects without a file get an excerpt of their README. Sessions are told they may add to and
correct these files. Examples are in [`examples/contexts`](examples/contexts).

## Features

### Tasks

Sessions log what they're working on with `task add`, `task note` and `task done`. The Tasks page
shows every session's open tasks across machines. A later session can take one over with
`task pick <id>`, which hands it the earlier notes.

### Hand-offs between sessions

When a session is asked for work that belongs to another project, it passes the work on rather
than doing it itself:

- `projects --sessions` lists every machine's projects and running sessions.
- `ping <project>` shows whether that project's session is running and can take a message.
- `message <project> "<text>"` pings, types the message into the running session, and waits until
  the receiving transcript shows it arrived. Each hand-off carries a reference such as
  `h-1a2b3c4d`; `ping <project> --ref <ref>` checks it later.
- If no session can take it, a **support session** starts with the message as its first prompt.

### Support sessions

Support sessions are named `support - <main session> - <device>`, so they sort together and stay
out of your way. A support session:

- sends its questions, approval requests and results to the main session that started it, never
  to you;
- may start further support sessions, which still answer to the original main session;
- closes itself with `close-session` when its part is done.

### Scheduled prompts

`schedule <project> "<time>" "<prompt>"`, or the web UI, starts a session with a prompt at a set
time. You can also schedule a message to a session that's already running. The History page
lists past prompts and can run them again.

### Guest and demo access

`set-guest-password <password>` adds a view-only login. Guests see your machines, projects and
history with names shortened, details blurred, and paths, prompts and attachments removed. Every
action is refused. With `hub.demoHostname` set, guest logins work only on that host, and owner
cookies are ignored there.

### Relay API

`add-relay <name> --project <project>` issues a token that another app (an alert bot, say) can
use to message those projects' sessions over HTTPS.

### Usage window scheduler

Optional and off by default. At the times you set, it starts a tiny session (by default with
Haiku) so that your Claude usage window begins then.

### Scripts page

On Windows, lists the scheduled tasks and long-running scripts that belong to your projects, with what they touch. Other platforms show an empty list.

## CLI

`npm run cli -- <command>`. Run it with no command to see the full list.

| Command | What it does |
|---|---|
| `init-hub`, `init-mfa`, `init-tunnel`, `init-agent` | Set up this machine |
| `install-hook`, `install-startup` | Add the SessionStart hook; run at login |
| `status` | Show configuration and discovered projects |
| `set-password`, `set-guest-password` | Change the owner password; manage view-only passwords |
| `task` | Log and finish this session's tasks |
| `projects`, `ping`, `message` | Find, check and hand work to other sessions |
| `close-session` | End the session it runs in |
| `schedule` | Start a session with a prompt at a set time |
| `restart-sessions` | Reopen sessions whose terminal died |
| `clean-sessions` | Archive idle sessions (`--dry-run` first) |
| `add-relay` | Issue a relay token for another app |
| `scheduler` | Configure the usage window scheduler |

## Security

This tool lets whoever signs in start Claude Code on your machines. Treat the hub like SSH access.

- **Sign-in:** a password plus an authenticator code, each code accepted once. Wrong attempts are
  limited per address and across all addresses, so guessing from many addresses is throttled too.
- **Cookies:** `HttpOnly`, `SameSite=Strict`, and `Secure` over HTTPS. To sign every browser
  out, change `hub.sessionSecret` and restart.
- **Machines:** agents need the agent token and, once `init-mfa` has run, a per-machine key issued
  after a one-time authenticator code.
- **Network:** the hub binds to `127.0.0.1`. The visitor-address header from Cloudflare is trusted
  only from the local tunnel.
- **Sessions:** the default permission mode makes Claude ask before running tools. Only switch a
  machine to `bypassPermissions` if you accept that anyone with your sign-in can run commands on it.
- **Defence in depth:** consider putting Cloudflare Access in front of the hub's host name, with a
  bypass for `/api/agent/*` and `/api/relay/*`, which use their own tokens.

Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Tests: `npm test`. There are no dependencies to install.

## License

[MIT](LICENSE)
