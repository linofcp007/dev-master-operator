# Changelog

## 1.0.0 — 2026-12-05

The first release: a front door and a bell over dev-spec-driven 1.47.0's autopilot run (`/executeTask --autopilot run [away]`).
No engine, no MCP server, no agents: the run, its record and the agents that do the work are dev-spec-driven's.

### Added
- **`/operate`** (user-only, prose): runs dev-spec-driven's own `dev-spec run report`, then `dev-spec run plan`, through the
  runnable CLI line dev-spec-driven's MCP server names, and shows both as printed. It never types, schedules or relaunches the line
  the plan names (only the user starts a run), never approves, signs off, merges or pushes. No `!` line and no `allowed-tools`:
  nothing widens what the model may run in its turn. Without dev-spec-driven 1.47.0 or later it says so.
- **The bell** — `hooks/notify-hook.js`, on two hooks.json entries: an ASYNC Stop entry (exec form; it runs in the background and
  never delays a turn — Claude Code does not enforce an async hook's timeout, so the hook bounds itself: its 12 s wait, the
  notifier's 8 s, a 2 s safety net) and a Notification entry (`idle_prompt | permission_prompt | elicitation_dialog |
  elicitation_url_dialog | agent_needs_input | quota_auto_resume_stale | quota_auto_resume_disabled` — every documented wait: the
  types Claude Code's hooks documentation names for its waits for the user, `quota_auto_resume_stale` included, and
  `quota_auto_resume_disabled` — Claude Code's usage-limit wait ending without a resume; with the grant still on, both ring
  "waiting": the run stopped at a usage limit; exec form, 10 s); any other event is silent. For the payload's session,
  dev-spec-driven's end notice (`dev-spec-autopilot-end-<h>.flag` in the OS temp folder, ≤ 1 KB, the text only) is shown as a
  desktop notification and deleted — claimed by a rename, so two hooks at once show it once; read through the opened file's own
  fstat (a regular file of this account's, never a link, a FIFO never waited on). On either event the grant's look comes first,
  then the notice's: an end landing between the two is seen at the second.
  - **At a turn's end (Stop):** the notice → shown. Else, while the session's autopilot grant exists (`dev-spec-autopilot-<h>.flag`,
    a regular file of this account's, its content never read), the hook waits for dev-spec-driven's own Stop hook's outcome — a
    look every 250 ms, 48 at most (12 s): the notice appears → shown; the grant is gone → one last look for the notice, then done;
    the grant is rewritten (another ino, mtimeMs or size: the run goes on) → done, silent. At the cap: silent. It relies on
    dev-spec-driven's order: the end notice written BEFORE the grant is removed, the grant rewritten when the run goes on, and the
    session's end notice removed at any prompt of that session.
  - **When Claude Code waits for you (Notification):** the notice → shown (one the Stop did not reach in time); else, while the
    grant exists, a "waiting for you" notification in the system's language (EN / PT / PT-BR / ES). Else nothing.
  It never answers and is silent on any trouble. `<h>` = the first 16 hex of sha1(session id): dev-spec-driven's
  `sessionFlagFile`, pinned with a fixed session id in both repositories.
- **lib/toast.js** — the OS's own notifier by its full path, never through a shell, the text as data only: Windows PowerShell 5.1's
  WinRT toast (a constant `-Command` script, the text in the child's environment through `CreateTextNode`; no module, no script
  file, no `-ExecutionPolicy`), `/usr/bin/osascript` (`on run argv`), `notify-send` from an absolute PATH entry (`--` before the
  text). An 8 s timeout.
- `plugin.json` declares no network host. Its own marketplace, `dev-master-operator-marketplace`.
- Tests (Node core, each file in its own hermetic process and temp folder), on Windows and in local Linux containers
  (`npm run test:docker`).

### Cost
In a session where no autopilot ran (the plugin is user-wide): one Node start per notification and per turn end (the latter in the
background), one sha1 per name, two lstats in the OS temp folder, no other module loaded, no wait, nothing written (counted by
`tests/01-hook.js` and `tests/05-process.js`). With the grant on, a Stop's wait is two lstats per look, 48 looks at most.

### Measured (Claude Code 2.1.335, headless, haiku)
- In a session hosted through the Agent SDK (stream-json, `--permission-prompt-tool stdio` — how the VS Code extension hosts
  Claude Code), Notification `idle_prompt` did not fire in 100 s of idle (and in 79 s in an earlier round's run);
  `permission_prompt` fired ~6.5 s after the permission request, and this plugin's hook — loaded with `--plugin-dir` — consumed the
  planted end notice and started the toast.
- In the same kind of host, this plugin's async Stop hook fired at each turn's end: it showed an end notice planted before the
  turn (gone when the result arrived) and — with the grant on at the turn's end — waited and showed a notice written 1 s after
  the result (gone within 0.2 s), with no Notification event in between.
- The Windows toast's command line carries the constant script intact; the text reaches the toast XML escaped (`<`, `&`, quotes,
  `$env:…`, accents) — ~0.4–0.5 s per toast.

### Known limits
- Measured headless, not in the VS Code extension itself. There the "waiting" notification comes at a permission prompt or an MCP
  form, not from idle (`idle_prompt` did not fire in an SDK host). A terminal's `idle_prompt` (documented, ~60 s) is unmeasured
  here; so is dev-spec's OSC 9 ring in Windows Terminal.
- An end dev-spec-driven decides more than 12 s after the turn ended is shown at that session's next notification, or never if the
  user types first (a prompt removes the notice). A one-shot `claude -p` kills any async hook still running at its teardown
  (documented): a `-p` session that exits when the run ends may never ring. Whether a background session (`claude --bg`) lets the
  async Stop hook ring is unmeasured.
- macOS and Linux notifications: built, unmeasured. OS notification settings may hide any notification. The hook fails silent (no
  Node, no notifier, a notifier past 8 s).
- The run's own limits are dev-spec-driven's (its docs): a new Claude Code process the agent starts looks typed — with `run`, the
  whole runnable roadmap; a prompt that a command Claude runs posts into its own session reads as typed too and can start a run
  (the same reach as a grant file written by hand); a grant file the agent writes pushes across checkpoints with no enforced gate
  loosened. The watchdog's 6 h cap needs Claude Code 2.1.301 or later.
