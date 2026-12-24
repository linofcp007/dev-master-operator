# CLAUDE.md — maintainer notes for dev-master-operator

Context for anyone (human or Claude) working on this plugin. Read it before changing anything.

## What this is
A Claude Code plugin: a front door (`/operate`) and a bell (an async Stop hook and a Notification hook) over dev-spec-driven's
autopilot run, and a handover (`/handoff`, `/takeover`) between sessions, chats or models — with or without dev-spec-driven.
**No engine.** The run — the grant, the push, the stops, the queue, the run record, the end notice — is dev-spec-driven's, and so
is the spec state a handover points at; anything that needs an engine belongs there, behind its facade, never here. No MCP
server, no agents, no settings of its own. The commands are prose (instructions to the model); the code is the hook, its
`lib/` and, 1.3.0, `scripts/operate.js` — /operate's `check` and `all`, which ask dev-spec's own CLI (by the path the model
passes), git and the shared data folder, and print one JSON document the prose presents. It decides nothing dev-spec decides.
`/learn` (1.5.0, `scripts/learn.js`) is the one part that is no dev-spec-driven business: the user's own corrections, across accounts.

## Hard constraints (the owner's)
- **No pull requests, no GitHub Actions, no hosted CI, no Dependabot / Renovate.** Branch locally, test locally (`npm test`,
  `npm run test:docker`), merge locally with `--no-ff`, push. No user-facing text may steer anyone toward PRs or CI
  (`tests/07-prose.js` reads the README, the commands and this file; CHANGELOG.md is exempt).
- **Zero runtime dependencies.** Node core only (`fs`, `os`, `path`, `crypto`, `child_process`); `tests/06-package.js` reads every
  `require()`.
- **No top-level `bin/`** (Claude Desktop's marketplace validator refuses a plugin that ships one).
- **Hooks in exec form** (`"command": "node", "args": ["${CLAUDE_PLUGIN_ROOT}/hooks/<x>.js"]`), and `hooks/hooks.json` is never named
  in `plugin.json` (Claude Code loads it itself; naming it loads it twice).
- **Never write a literal U+FEFF**, nor an HTML comment opener / closer in a `.js` file (build them: `"<" + "!--"`).
- **The Bash tool eats backslashes** in heredocs and `node -e`: edit escape-bearing code (the PowerShell script's AppId, Windows
  paths) with the Edit / Write tools.
- **Nothing leaves the machine.** `plugin.json` declares `"network": { "hosts": [] }`; the notifiers are the OS's own.

## The shared data folder (1.3.0 — a contract with other apps, versioned by each file's `version`)
`~/.pdk/dados` (or `DEV_MASTER_OPERATOR_DATA_DIR`): one JSON file per topic, each `{ schema: "pdk.<topic>", version: 1,
generatedAt (UTC ISO), staleAfter (UTC ISO, optional — 1.3.1), source, description, data }`, English field names. Another app creates the folder (the PDK AI Hub, with a
LEIA-ME inside); this plugin **never creates it** (`lib/data.js existingDir`: a real folder, never a link) and writes only there:
- `runs.json` (`pdk.runs`): `data.runs[]` `{ project, session (sha256 of the id, 16 hex — never the id), endedAt, text (≤ 1024) }`,
  the last 50, newest last — by the hook, after the toast of a run's end (never for "waiting" / "resumed"), through the REAL fs
  (`io.dataFs` in tests), silent on trouble.
- `projects.json` (`pdk.projects`): `data { root, projects[] { folder, name, specs, features[], lastRun, handoff } }` — by
  `operate.js all`.
It reads `accounts.json` (`pdk.accounts`: `data.accounts[] { id, name, configDir, limits[] { kind, name, usedPercent, resetsAt } }`,
`data.recommended`), `security.json` (1.4.0 — `pdk.security`: `data.projects[] { folder, result: passed | blocked | incomplete |
scanned, blocking, checkedAt, changedSince }`, `data.neverChecked[]` folders: dev-guardian's LAST result, for `check`'s `security`
item — ok only for a pass with `changedSince` false in a file still good; it never makes `check` a no by itself) and
`capacity.json` (`pdk.capacity`: `data.accounts[] { id, hoursLeft }`), stale past the file's own
`staleAfter` (believed when after `generatedAt` and within 24 h of it) — else past 35 minutes: the PDK AI Hub's tray icon reads once
in 15 minutes with its window closed (its setting: 5 to 60), so a fixed 15 called good data old in every cycle (1.3.0). `runs.json` is
read, added to and written under `runs.json.lock` (`withLock`: a `wx` file with a token; one older than 10 s is removed; after 2 s
the record is written without it), and a rename Windows refuses (EPERM / EACCES / EBUSY: open elsewhere) is tried 8 times. A file
of another schema, past 512 KB, or a link is never replaced; a write is a `wx` temp file + rename. Never a token, key, login,
e-mail or conversation text. Version 1 readers ignore keys they don't know: add keys freely, bump `version` only to change one.
The test runner points `DEV_MASTER_OPERATOR_DATA_DIR` at a folder that does not exist — a test never writes the user's.

## The contract with dev-spec-driven (frozen — a change is a change in BOTH repositories)
Two files in the OS temp folder, per Claude Code session, named by dev-spec-driven's `hooks/hook-utils.js` `sessionFlagFile(kind,
id)` = `<os.tmpdir()>/dev-spec-<kind>-<first 16 hex of sha1(String(id))>.flag`:
- `sessionFlagFile("autopilot", id)` — the grant. The operator reads its EXISTENCE (a regular file of this account's) and, during a
  Stop's wait, its lstat's ino / mtimeMs / size — never its content or format.
- `sessionFlagFile("autopilot-end", id)` — the end notice: the text only, ≤ 1 KB, written by dev-spec when an autopilot ends in that
  session. The operator claims it (rename), shows it, deletes it.
- **The order the Stop's wait relies on** (DECISIONS-OP Amendment 1): dev-spec writes the end notice BEFORE it removes the grant
  (so during a Stop, at every instant at least one of the two files exists until the end is announced — a reader that finds
  neither knows no end is coming); it rewrites the grant when the run goes on (another ino / mtimeMs / size); and any prompt of the
  session removes its end notice.
`tests/02-names.js` pins both names with the fixed session id `16df1e86-5bd9-41e3-9103-241b2b1595df` →
`dev-spec-autopilot-c448625feaa107e6.flag` / `dev-spec-autopilot-end-c448625feaa107e6.flag`; dev-spec-driven pins the same.
The operator never names a dev-spec file beyond these two, never reads `.specs/`, and never copies a dev-spec rule (finding the
dev-spec CLI is the model's, through the line dev-spec's MCP server prints — `/operate` is prose). The handover commands only ask
whether a `.specs/` folder exists, then name dev-spec's own commands (`spec_status {}` / `dev-spec list`, `dev-spec next-action
<feature>`, `dev-spec run report`) — never a `.specs/` file. dev-spec-driven never names this plugin: its end notice is a file any
notifier may read.

## Layout
```
.claude-plugin/plugin.json      name, version, commands, network.hosts [] — NO hooks key, no mcpServers
.claude-plugin/marketplace.json dev-master-operator-marketplace (owner linofcp007), one plugin from ./
commands/operate.md             /operate [words] — user-only prose: plain words first in every mode (1.4.0), then dev-spec run report and run plan as printed, whole; words → run plan --until (1.2.0); check · all · history · verify (1.3.0)
commands/handoff.md             /handoff [note] — user-only prose: read-only git → <main worktree>/.handoff/LATEST.md (git-ignored)
commands/learn.md               /learn [days | list | remove <rule>] — user-only prose over scripts/learn.js (1.5.0)
commands/takeover.md            /takeover [path] — user-only prose: read the handover, re-check its anchors, never inherit a permission
hooks/hooks.json                TWO entries: Stop (async; its 30 s is not enforced) · Notification idle_prompt|permission_prompt|elicitation_dialog|elicitation_url_dialog|agent_needs_input|quota_auto_resume_stale|quota_auto_resume_disabled|quota_auto_resume_fired (10 s)
hooks/notify-hook.js            decide(raw, io) — the grant looked at, then the notice: the notice (+ runs.json, 1.3.0), else the grant (Stop: wait for dev-spec's outcome; Notification: "waiting", or "resumed" on quota_auto_resume_fired), else nothing
lib/toast.js                    the OS notifier: PowerShell WinRT toast / osascript / notify-send — absolute path, no shell
lib/text.js                     its two sentences ("waiting", "resumed") in EN / PT / PT-BR / ES, by the machine's locale
lib/data.js                     the shared data folder: dataDir · existingDir · readDoc · writeDoc (atomic) · recordRunEnd (runs.json)
scripts/operate.js              /operate check · all → one JSON document (dev-spec's CLI by its path, git, the data folder); all → projects.json
scripts/learn.js                /learn collect · apply · list · remove → one JSON document (the accounts' transcripts read, their CLAUDE.md written)
scripts/test-runner.js          the suite: each tests/NN-<area>.js in its own hermetic process; last line `N passed, M failed`
scripts/test-docker.js          the suite in Linux containers (local Docker, --network none, read-only mount)
tests/                          01-hook · 02-names · 03-toast · 04-text · 05-process · 06-package · 07-prose · 08-data · 09-learn (+ harness.js, fixtures/)
```

## The hook's rules
- **Silent on any trouble, never an answer.** No stdout on any path, exit 0 always (a Notification hook can't block, an async Stop
  hook's output is never read; this one has nothing to tell Claude Code). Events: Notification and Stop; any other (or none named)
  → silent with no file call. A run's end shown also leaves one `runs.json` entry where the shared data folder exists (lib/data.js,
  loaded only then).
- **Cheap where nothing runs:** one sha1 per name and TWO lstats in a session where no autopilot ran, on either event — no wait;
  `lib/` loads only when a toast is due. `tests/01-hook.js` (in-process, an fs that counts) and `tests/05-process.js` (a spawned
  hook with a recorder preload: fs calls under its temp folder, modules loaded) hold the count — a count, never a time.
- **The start: the grant's lstat, then the notice's** (either event). dev-spec writes the notice, then removes the grant: an end
  landing between the two looks is seen at the second (the poll's last look keeps the same order). Still two lstats.
- **The Notification matcher** is every documented wait: the types Claude Code's hooks documentation names for its waits for the
  user, `quota_auto_resume_stale` included, and `quota_auto_resume_disabled` — Claude Code's usage-limit wait ending without a
  resume; with the grant still on, both ring "waiting": the run stopped at a usage limit. And (1.3.0) `quota_auto_resume_fired` —
  Claude Code going on by itself after a usage limit, no wait —: with the grant on it rings "resumed" (lib/text.js RESUMED). Claude
  Code fires nothing when a usage-limit wait STARTS, nor for a turn running long (its hooks documentation, 2026-12-22): a run stuck
  without progress is dev-spec's to end (its stall and no-progress ends ring the notice). An exact list (letters, `_` and `|`;
  `tests/06-package.js`).
- **The Stop's wait** (the grant on, no notice at the start): a look every `POLL_MS` (250), at most `POLL_MAX` (48 — 12 s, past
  dev-spec's own 10 s Stop hook; `tests/06-package.js` holds that relation). Claude Code does not enforce an async hook's
  `timeout` (hooks.json's 30 is inert): this cap, the notifier's 8 s and the 2 s safety net are the hook's only bounds. Each look:
  the notice (→ claim, toast, done); the grant (gone — or no longer a regular file of this account's — → one last look for the
  notice, then done; another ino / mtimeMs / size → done, silent). At the cap: silent — never the "waiting" toast from a Stop. The sleep is `Atomics.wait` (no CPU, no timer); the
  tests inject `io.sleep`, which counts the looks and lets dev-spec act at the k-th.
- **The notice:** lstat (a regular file of this account's, ≤ 1 KB) → rename to a claim name of this process's own → open
  `O_RDONLY | O_NONBLOCK | O_NOFOLLOW` (where defined) → judged by the fd's own fstat → read ≤ 1 KB → close → unlink. The rename
  is the arbiter between two hooks at once (two notifications, or a Stop and a notification); Windows has no `O_NOFOLLOW` (the lstat before the claim is the guard there —
  only this account writes in its temp folder).
- **The notifier:** by its absolute path (a bare name would be looked up in the project first on Windows); its working folder the
  plugin's own; `stdio: "ignore"`, `windowsHide`, a timeout under the hook's 10 s; the text in the environment (Windows) or as
  arguments after the script (macOS) / after `--` (Linux), never inside the script.

## The handover commands (`/handoff`, `/takeover`)
- **Prose, no engine.** Two user-only command files (`disable-model-invocation: true`, no `allowed-tools`, no `!` line): no
  hook, no MCP server, no agent, no runtime code. A rule that needs code belongs in dev-spec-driven, never here.
- **Read-only git.** Every git command they name reads (`rev-parse`, `worktree list`, `status`, `log`, `stash list`, `ls-files`,
  `merge-base --is-ancestor`); neither commits, pushes, stashes, branches or cleans. `/handoff` writes only under
  `<main worktree>/.handoff/` (the first entry of `git worktree list --porcelain`), with the model's file tools, never a shell
  command (the note and the decisions are the user's text).
- **The file.** `LATEST.md`: `# Handover — <repo> — <YYYY-MM-DD HH:MM>`, the "context, not proof" line, then ten sections whose
  headings are English and stable (What this is · Where it's at · What's left · Next step · Decisions of the user · Verified ·
  Claimed, not verified · Anchors · Running · Resume); the body in the conversation's language. A previous `LATEST.md` is kept
  as `<YYYY-MM-DD-HHMM>.md` (no `:`, Windows). No secret, no whole diff or log.
- **`.handoff/.gitignore` holding `*` comes first**, before any other file of the folder is written: nothing in it is ever
  committed. A file of `.handoff/` git already tracks is reported to the user, never removed from the index by the model.
- **dev-spec-driven is the system of record** for spec state: the handover records the next-action COMMAND per in-flight
  feature, never its output; `/takeover` runs it and its answer wins over the handover.
- **Never inherit, never standing.** `/handoff` records an approval, a grant (autopilot, away) or a yes to push / merge / tag /
  release / delete under Decisions as dated history only; `/takeover` never acts on one, nor accepts a security finding on an
  inherited ruling — it asks. It re-checks every anchor (a Verified item whose commit moved is "claimed (moved since)"), runs
  only the cheapest check and asks before one over ~2 minutes, and checks Running items by id / path only — never stops or cleans
  anything by name or pattern.
- `tests/07-prose.js` pins these rules sentence by sentence (and the README's account of them); `tests/06-package.js` counts the
  command files.

## /learn (1.5.0 — `scripts/learn.js`, `commands/learn.md`)
The model proposes, the user accepts, the script holds what must not depend on either:
- **Whose words.** `human()`: a record counts only when Claude Code says the user typed it (`origin.kind: "human"`; an older record without
  `origin`: no meta / sidechain / summary / system mark), plus a queued message and the reason given when refusing a tool call.
  `typed()` takes out every block a program put around it (any tag whose name holds a `-` or a `_`), code and quotes. A new
  record type is silent until it is added here, on purpose. The same message in two files (a resumed or forked session) is one, by its
  timestamp and text; accounts that share one `projects` folder are read once, by its real path.
- **No secret printed, no text kept.** `speaksOfSecret()` leaves out whole a message that names a password, a token, a key (32 of 55
  everyday phrasings got past a value cut out of its sentence — never go back to that alone); `redact()` cuts the shapes from the rest.
  "pass" is a word of its own: always a password in Portuguese and Spanish (`RE_IBERIAN`), in English only as a noun ("tests pass" stays).
  Both hide too much rather than too little; `learn.json` holds ids, a session hash and one
  flag per message, and the text of the rules the user declined. A rule whose text `shapes` would change is refused
  (it may speak of passwords, never hold one), and so is any character that can't be seen.
- **Evidence.** `apply` takes ids of the last `collect` (24 h) and counts them itself: two sessions, or one message with the `rule`
  signal. The signals are a net for the model to read, never a verdict.
- **The section.** Between the two `learn:start` / `learn:end` comments (built in the source: no literal opener in a `.js`), each a whole
  line outside a code block (one in a list or a quote too); every other byte stays, and a rule put in and taken out gives the same file
  back (no blank line is added; only a file with no line end at its end keeps the one it was given).
  A file with a second name (hard link) is written in place. A link, a code block never closed, another encoding, a mark missing or doubled, a file changed meanwhile: that account is refused, the others are
  written. `@` before a word is refused in a rule: in a CLAUDE.md it loads a file.
- **Transcripts are large** (gigabytes; a file can pass the longest string Node holds): read in 8 MB pieces, a line parsed only when its
  bytes hold a user record, 75 s at most, newest file first, and the answer says what was not read.
- **Tests** never see the user's home: the runner sets HOME / USERPROFILE inside the test's folder. Never print the real
  conversations while working on it: counts and shapes only.

## Tests
`npm test` → `node scripts/test-runner.js [--only <NN|name>] [--jobs <n>]`. Each file runs in its own process with a fresh temp
folder as its cwd and its TMP / TEMP / TMPDIR (so `os.tmpdir()` is that folder), the shell's CLAUDE_* / DEV_SPEC_* /
DEV_MASTER_OPERATOR_* / NODE_OPTIONS… dropped. A check that can't run here (a FIFO or `O_NOFOLLOW` on Windows, an executable bit)
calls `skip()` — a skip line, never a pass. Tests never show a real notification: in-process rows inject a toaster; spawned rows
`--require` `tests/fixtures/record.js`, which records `spawnSync` instead of running it. Run them on Windows AND in Linux
(`npm run test:docker`) before a release. Add a row when you change behaviour, and write its mutation first (what breaks if the new
line is deleted or inverted).
