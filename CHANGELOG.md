# Changelog

## 1.0.0 — 2026-12-05

The first release: a front door and a bell over dev-spec-driven 1.47.0's autopilot run (`/executeTask --autopilot run [away]`).
No engine, no MCP server, no agents: the run, its record and the agents that do the work are dev-spec-driven's.

### Added
- **`/operate`** (user-only, prose): runs dev-spec-driven's own `dev-spec run report`, then `dev-spec run plan`, through the
  runnable CLI line dev-spec-driven's MCP server names, and shows both as printed. It never types, schedules or relaunches the line
  the plan names (only the user starts a run), never approves, signs off, merges or pushes. No `!` line and no `allowed-tools`:
  nothing widens what the model may run in its turn. Without dev-spec-driven 1.47.0 or later it says so.
- **The bell** — `hooks/notify-hook.js`, one Notification entry (`idle_prompt | permission_prompt | elicitation_dialog |
  agent_needs_input`, exec form, 10 s): for the payload's session, dev-spec-driven's end notice (`dev-spec-autopilot-end-<h>.flag`
  in the OS temp folder, ≤ 1 KB, the text only) is shown as a desktop notification and deleted — claimed by a rename, so two
  notifications at once show it once; read through the opened file's own fstat (a regular file of this account's, never a link,
  a FIFO never waited on). Else, when the session's autopilot grant exists (`dev-spec-autopilot-<h>.flag`, its content never
  read), a "waiting for you" notification in the system's language (EN / PT / PT-BR / ES). Else nothing. It never answers and is
  silent on any trouble. `<h>` = the first 16 hex of sha1(session id): dev-spec-driven's `sessionFlagFile`, pinned with a fixed
  session id in both repositories.
- **lib/toast.js** — the OS's own notifier by its full path, never through a shell, the text as data only: Windows PowerShell 5.1's
  WinRT toast (a constant `-Command` script, the text in the child's environment through `CreateTextNode`; no module, no script
  file, no `-ExecutionPolicy`), `/usr/bin/osascript` (`on run argv`), `notify-send` from an absolute PATH entry (`--` before the
  text). An 8 s timeout.
- `plugin.json` declares no network host. Its own marketplace, `dev-master-operator-marketplace`.
- Tests (Node core, each file in its own hermetic process and temp folder), on Windows and in local Linux containers
  (`npm run test:docker`).

### Cost
In a session where no autopilot ran (the plugin is user-wide): one Node start per notification, one sha1 per name, two lstats in the
OS temp folder, no other module loaded, nothing written (counted by `tests/01-hook.js` and `tests/05-process.js`).

### Measured (Claude Code 2.1.335, headless, haiku)
- In a session hosted through the Agent SDK (stream-json, `--permission-prompt-tool stdio` — how the VS Code extension hosts
  Claude Code), Notification `idle_prompt` did not fire in 100 s of idle (and in 79 s in an earlier round's run);
  `permission_prompt` fired ~6.5 s after the permission request, and this plugin's hook — loaded with `--plugin-dir` — consumed the
  planted end notice and started the toast.
- The Windows toast's command line carries the constant script intact; the text reaches the toast XML escaped (`<`, `&`, quotes,
  `$env:…`, accents) — ~0.4–0.5 s per toast.

### Known limits
- The VS Code extension (an Agent SDK host): no notification when a run simply ends — only at the next permission prompt of that
  session (measured headless; unmeasured in the extension itself). A terminal's `idle_prompt` (documented, ~60 s) is unmeasured
  here; so is dev-spec's OSC 9 ring in Windows Terminal.
- macOS and Linux notifications: built, unmeasured. OS notification settings may hide any notification.
- A notice not shown before the user typed is shown at that session's next notification. A background session (`claude --bg`)
  rings nothing at its end. The hook fails silent (no Node, no notifier, a notifier past 8 s).
- The run's own limits are dev-spec-driven's (its docs): a new Claude Code process the agent starts looks typed — with `run`, the
  whole runnable roadmap; a grant file the agent writes pushes across checkpoints with no enforced gate loosened.
