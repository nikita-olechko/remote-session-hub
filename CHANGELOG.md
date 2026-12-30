# Changelog

This project follows [Semantic Versioning](https://semver.org).

## 0.1.0 (unreleased)

First public release.

- Hub with web UI, password plus authenticator sign-in, and per-machine approval.
- Agents for Windows, macOS and Linux that start Claude Code Remote Control sessions in project folders.
- Project context files injected at session start.
- Tasks page, scheduled prompts, prompt history and a view-only guest mode with an optional demo host.
- Guest mode shows sample tasks, approvals and activity; README screenshots taken from it.
- Hand-offs between sessions with delivery receipts, and support sessions that answer to the session that started them.
- Task states (waiting, blocked, failed) and hand-offs as linked tasks that wake the waiting session when they close.
- A hub inbox that delivers held messages by typing them in, through session hooks, or by reopening the task; hand-offs to offline machines are held.
- Approvals granted on the Tasks page, hand-off caps with a pause switch, an activity log, machine capability reports, and an automatic resume for orphaned hand-offs.
- Decide-or-ask rules in every session's context; optional inbox, approval-gate and stop-nudge hooks.
- Safe defaults: MFA required, loopback-only hub, sessions ask before running tools, scheduler and cleanup off.
