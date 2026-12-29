# Contributing

Thanks for helping. Bug reports, fixes and small focused features are all welcome.

## Before you start

- For anything bigger than a bug fix, open an issue first so we can agree on the approach.
- Security problems go through [SECURITY.md](SECURITY.md), not public issues.

## Development

```bash
npm test            # unit tests, no network and no real config touched
npm run cli -- help # the CLI
```

There are no dependencies. Keep it that way unless there is a strong reason: every dependency is
code that runs next to your Claude sessions.

## Guidelines

- **One purpose per module.** Keep files short, and group related modules in their own folder.
- **Comments:** short ones that say what something does, not why it was asked for.
- **Tests:** add or update tests in `test/` for behaviour you change. Tests must not read or
  write `~/.remote-session-hub` or `~/.claude`; use the helpers in `test/support/`.
- **Safe defaults:** a new option that widens access starts off.
- **Platforms:** say in the pull request which operating systems you tested on.

## Pull requests

Keep them small, describe what changed and how you tested it, and make sure `npm test` passes.
By contributing you agree your work is released under the [MIT license](LICENSE).
