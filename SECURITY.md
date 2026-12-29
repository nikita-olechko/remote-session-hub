# Security policy

Remote Session Hub lets whoever signs in start Claude Code sessions on your machines, so security
problems matter more here than in most small tools.

## Reporting a vulnerability

Please **don't open a public issue**. Report it privately through
[GitHub's private vulnerability reporting](../../security/advisories/new) for this repository.
Include what you found, how to reproduce it, and what an attacker could do with it.

You should get an answer within a week. Fixes go out as a new release, and the advisory is
published once users have had a chance to update.

## Supported versions

Only the latest release gets security fixes.

## Scope

In scope: sign-in and session handling, the agent and relay APIs, machine approval, guest and
demo redaction, and anything that lets someone run commands on a machine without signing in.

Out of scope: what a signed-in owner can do (that is the point of the tool), and machines set to
`bypassPermissions` doing what they were told.

## Trust model

- **The owner sign-in is the root of trust.** Anyone who has the password and an authenticator code can start sessions on every machine.
- **Every approved machine is trusted equally.** A machine with the agent token and its key can message, hand work to, and start sessions on any other machine. If one machine is compromised, treat them all as reachable, and rotate `hub.agentToken`.
- **Relay tokens** can only message the projects they were issued for.
- **Approvals** are granted only from the owner's Tasks page. A grant covers one use, by the machine and session that asked for it, within 24 hours.
- **The optional gate hook is a safety net, not a sandbox.** It blocks listed commands without a granted approval, but it lets commands through if the hook itself fails to run. Use Claude Code's permission settings for hard limits.
- **Messages between sessions are text the receiving model reads.** A session that processes untrusted content (web pages, emails) can pass instructions on in a hand-off. Hand-offs carry no authority of their own: approvals still come only from the owner.

## Hardening checklist

- Keep `hub.webMfa` on and the hub on `127.0.0.1` behind the tunnel.
- Use a long, unique web password (`init-hub` generates one).
- Leave `agent.permissionMode` at `default` unless you accept the risk.
- Consider Cloudflare Access in front of the hub, bypassing `/api/agent/*` and `/api/relay/*`.
- Rotate `hub.agentToken` and `hub.sessionSecret` if a machine is lost.
