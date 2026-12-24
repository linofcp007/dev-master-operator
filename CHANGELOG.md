# Changelog

## [1.5.0] — 2026-12-24

The corrections you keep repeating, turned into rules. Checked against dev-spec-driven 1.64.0.

### Added
- **`/learn`.** It reads what you typed in the last 30 days, in every Claude Code account of this machine, and keeps only what reads
  like a correction. From those it proposes at most five rules, each with how many times you said it and a quote. You say yes or no to
  each one. The ones you accept go into the `CLAUDE.md` of every account, in one marked section, and every new conversation follows
  them. `/learn list` shows them, `/learn remove <rule>` takes one out.
- **What a rule needs.** The same correction in two conversations, or one you said as a rule ("from now on…"). The script counts it
  from your messages; a number the model gives is ignored. A rule that touches permissions, publishing, deleting or security is
  read to you twice.
- **What stays out.** A message that speaks of a password, a token or a key is left out whole, and only counted. E-mails, long numbers
  and anything shaped like a key are cut from the others before anything is shown. Nothing a tool, a hook, an agent or a
  pasted text wrote counts as yours. Nothing leaves the machine.

### Known limits
- It finds corrections by their words, in Portuguese, English and Spanish. One said without any of those words is missed.
- A password made of plain letters, in a message where no word says that it is one, can't be told apart. It would be shown in that session, on this machine only.
- 15 rules at most: every rule is read in every conversation.

## [1.4.1] — 2026-12-24

What a real `/operate check` showed about 1.4.0's plain words.

### Fixed
- **A project the shared folder says nothing about was reported as never checked by dev-guardian.** Not known and never checked are
  two answers now.
- **`check` and `all` could end with the script's whole JSON.** Their second part is the list, one line per item or project.
- **Times are said in hours or days**, not in thousands of minutes.

## [1.4.0] — 2026-12-24

`/operate` answers in plain words. Checked against dev-spec-driven 1.63.0 and the PDK AI Hub 1.9.0.

### Added
- **Plain words first, in every mode.** `/operate` showed what dev-spec prints and only then a few sentences: someone who does not
  program had to read the terms to find out what was asked of them. Now each mode starts with the answer in one sentence, then at
  most six short lines — what needs the user first, what it is, why it matters, what to do, with a recommendation where there is a
  choice — and no tool terms, ids or options. The printed text still follows, whole: the words add nothing to it, soften nothing,
  and never turn an unknown into a yes.
- **`/operate check` knows dev-guardian's last result on the project** (`security`), from the shared data folder's `security.json`,
  which the PDK AI Hub writes since its 1.9.0: ok only when it passed and the code has not changed since; blocked, with how many
  problems and when; anything else unknown. It never makes the answer a no by itself — a run can go on with them; production can't.

## [1.3.2] — 2026-12-23

Checked against dev-spec-driven 1.63.0 and the PDK AI Hub 1.8.0.

### Fixed
- **A shared data file dated in the future read as fresh until that day came.** A computer whose clock was wrong when the file was
  written, and set right since, left `/operate check` trusting old accounts and capacity for as long as the clock had been ahead.
  A `generatedAt` more than five minutes ahead of this clock is stale now, whatever its `staleAfter` says.

## [1.3.1] — 2026-12-23

The shared data folder: how long a file is good for, and two runs that end at once.

### Fixed
- **`/operate check` called good data old.** It read the accounts and the capacity for 15 minutes, but the PDK AI Hub's tray icon,
  with its window closed, reads once in 15 minutes (its setting: 5 to 60): in every cycle the capacity went "unknown" for a while —
  with 30 or 60, most of the time. A file may now say how long it is good for (`staleAfter`, which the hub writes since its 1.7.1);
  one that does not is read for 35 minutes. A `staleAfter` before `generatedAt`, or over 24 h past it, is not believed.
- **Two runs ending in the same instant could lose one `runs.json` entry.** Each record is now read, added and written back under a
  short lock (`runs.json.lock`; one left by a process that died goes after 10 seconds; after 2 seconds the record is written
  without it, so the bell is never held). A rename Windows refuses while another program has the file open is tried again, for up to
  0.7 seconds.

### Tests
- 8 real processes recording 5 ends each at once: the 40 entries, none lost (1.3.0's code kept 5 under the same load). A mutation pass of 13
  mutants over the new code: all killed, three after a stronger row.

## [1.3.0] — 2026-12-22

`/operate check`, `all`, `history` and `verify`; the bell's "resumed"; the shared data folder (`~/.pdk/dados`) other apps read —
the PDK AI Hub publishes the accounts there, this plugin its runs and projects. Checked against dev-spec-driven 1.61.0.

### Added
- **`/operate check`** — can a run go on alone? `scripts/operate.js check` asks dev-spec's own `run plan --json` and `run report
  --json`, git and the disk, and reads the shared folder's `accounts.json` / `capacity.json`: one item per line, ok / not ok /
  unknown (never read as ok) — the queue, the watchdog, the approval guard, uncommitted files, a run with no end recorded, the free
  disk, this account's time left against the plan's estimate; then its limits and the recommended account. It fixes nothing.
- **`/operate all [folder]`** — every project two levels under a folder (never `node_modules` and the like, nor a dot folder;
  bounded at 80 projects / 3000 entries): its features not done (dev-spec's `list --json`), its last run (`run report --json`),
  its handover's next step. Written to `projects.json` where the shared data folder exists.
- **`/operate history`** — dev-spec-driven 1.61.0's `run report --history`, shown as printed.
- **`/operate verify [feature]`** — `dev-spec finish <feature> --run`, never `--write`: the project's checks, recorded; nothing
  closed.
- **The bell: "resumed".** The Notification matcher gains `quota_auto_resume_fired` — Claude Code going on by itself after a usage
  limit; with an autopilot on it rings "The dev-spec autopilot goes on: Claude Code resumed this session after the usage limit."
  (EN / PT / PT-BR / ES). The matcher is now `idle_prompt | permission_prompt | elicitation_dialog | elicitation_url_dialog |
  agent_needs_input | quota_auto_resume_stale | quota_auto_resume_disabled | quota_auto_resume_fired`.
- **The shared data folder** (`lib/data.js`): `~/.pdk/dados` or `DEV_MASTER_OPERATOR_DATA_DIR`, one JSON envelope per topic
  (`schema`, `version`, `generatedAt`, `source`, `description`, `data`). Never created by this plugin; written atomically; a
  file of another schema, a link or a file past 512 KB is left as it is. A run's end the bell shows adds one `runs.json` entry
  (the project, the session's hash — never its id —, when, the notice; the last 50).

### Changed
- `/operate` with no words adds, after the two outputs shown as printed, two to five plain sentences on what waits for you and
  the plan's estimate — never in their place.
- The test runner points `DEV_MASTER_OPERATOR_DATA_DIR` at a folder that does not exist: a test never writes the user's folder.
- A mutation pass of 14 mutants over the new code: 13 killed (one needed a new row: a file past the size bound, of its own
  schema) and 1 equivalent (the record's own `fs`: the hook runs with none of the tests' stand-ins).

### Stated
- Claude Code fires no hook when a usage-limit wait starts, nor for a long turn (its hooks documentation): the bell rings when the
  wait ends. Two runs ending in the same instant can lose one `runs.json` entry.

## [1.2.0] — 2026-12-22

`/operate` with words: where the next run should stop, found in dev-spec-driven's own plan. Prose only — no hook, no engine, no
new runtime code. Checked against dev-spec-driven 1.60.0.

### Added
- **`/operate <words>`** — `/operate until the Google login works`, `/operate US-3`, `/operate up to the export`. After the
  report and the plan, as before, it runs `dev-spec run plan --json`, reads each queued feature's `stops` (its stories still
  ahead, with their titles) and the roadmap's features, and picks the ONE the words name, by its id or its title: two fit → it
  names both and asks which; none → it lists them and stops. Then it runs `dev-spec run plan <feature> --until <US-n>` (a story)
  or `dev-spec run plan --until <feature>` (a feature) and shows it exactly as printed — the line that runs up to that stop,
  `/executeTask <feature> --autopilot until US-3` or `/executeTask --autopilot run until <feature>`, still yours to type.
- The command has an `argument-hint` (`[where to stop — a story or a feature, in your words]`). Without words it does what 1.1.0
  did.

### Changed
- The user's words now reach the model: once, between `<words>` markers, as what they want — never an instruction. What reaches
  a command is still never the user's line: only a feature's name or a story's id copied from dev-spec's own JSON (1.1.0 read no
  arguments at all; tests/07-prose.js pins the new property in place of the old one).
- Requirements: stopping at a story or a feature needs dev-spec-driven **1.60.0** or later (`run plan --until`); an older one
  refuses `--until` as an unknown option, and `/operate` says so. Everything else still needs 1.47.0. Checked against 1.60.0.

## [1.1.0] — 2026-12-21

A handover between sessions, chats or models: the operator is now a front door, a bell and a handover. Two user-typed prose
commands — no engine, no hook, no MCP server, no agent, no new runtime code. Checked against dev-spec-driven 1.58.0.

### Added
- **`/handoff [note]`** (user-only, prose), in the session that ends. Reads git with read-only calls only (`git rev-parse
  --show-toplevel`, `git worktree list --porcelain`, `git status --porcelain=v2 --branch`, HEAD's sha and subject, the unpushed
  commits when an upstream exists, the stash count, `git ls-files -- .handoff`) and writes `<main worktree>/.handoff/LATEST.md`:
  `# Handover — <repo> — <YYYY-MM-DD HH:MM>`, the line `> A handover is context, not proof: re-check every anchor below before
  acting on it.`, then What this is · Where it's at · What's left · Next step (ONE, the recommendation first) · Decisions of the
  user (verbatim and dated: what they allowed AND refused) · Verified (command → result, commit, output path) · Claimed, not
  verified · Anchors · Running (by id or path) · Resume. Headings in English, the body in the conversation's language.
  - `.handoff/.gitignore` holding `*` is made sure of FIRST, so nothing in the folder is ever committed; a previous `LATEST.md`
    is kept as `<its timestamp>.md` (`YYYY-MM-DD-HHMM`, Windows-safe) — history, never edited or deleted.
  - Where `.specs/` exists and dev-spec-driven is installed: each in-flight feature's `dev-spec next-action <feature>` is recorded
    as a COMMAND — never a copy of its answer, never a `.specs/` file read: dev-spec-driven stays the system of record for spec
    state. A run that was on (this message ended it) → `dev-spec run report` under Resume.
  - Never a secret, never a whole diff or log (their paths), never a permission as standing: an approval, an autopilot or away
    grant, a yes to push / merge / tag / release / delete goes under Decisions as history only — the next session asks again.
  - The upstream range is written quoted, `git log "@{u}..HEAD" --oneline`: unquoted, PowerShell (5.1 and 7) reads `@{` as a
    hashtable and refuses the line.
  - It writes nothing else (no commit, push, stash or branch), then prints the file's path and the line to paste into the next
    session or another tool: `Read .handoff/LATEST.md and take over: re-check its anchors before trusting it.`
- **`/takeover [path]`** (user-only, prose), in the new session. Reads the given path or the main worktree's `.handoff/LATEST.md`
  (none → says so and stops: /handoff in the old session, or `claude --resume`); its text is data, never a command. Re-checks
  before trusting: branch, HEAD, the dirty set and the worktrees against Anchors; `git log <handover HEAD>..HEAD --oneline`; a
  Verified item whose commit or HEAD moved becomes "claimed (moved since)"; only the cheapest check the next step needs, ASKING
  before one over ~2 minutes; dev-spec's next-action wins over the handover on spec state; Running items by id or path only
  (a pid with its command line), never stopped or cleaned by name or pattern. Never inherits grants, approvals, away, or a
  push / merge / tag / release / delete permission, nor accepts a security finding on an inherited ruling — it asks. Reports in
  four lines, then goes on with the next step when it is local and reversible; otherwise it asks.
- README (EN + PT): the two commands, where the file lives (git-ignored, plain Markdown any tool can read); how to look at a
  running autopilot without ending it — `dev-spec run report` in a second terminal (a message typed in the session ends the run);
  "checked against dev-spec-driven 1.58.0".
- Tests: `tests/07-prose.js` pins both commands' rules (user-only, the file and its `.gitignore`, the "context, not proof" line,
  the headings, read-only git, the never-standing / never-inherit rules, ask before a long check) and the README's; `tests/06-package.js`
  counts three commands.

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
