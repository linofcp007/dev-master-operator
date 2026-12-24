# dev-master-operator

A front door, a bell and a handover for Claude Code: the first two over
[dev-spec-driven](https://github.com/linofcp007/dev-spec-driven)'s autopilot run, the third between sessions, chats or models.

dev-spec-driven 1.47.0 can run a project's roadmap unattended: you type `/executeTask --autopilot run` — or
`/executeTask --autopilot run away` when its approval guard is at ask or deny — and it works through the features whose tasks you
approved, one at a time, while you are away. dev-master-operator adds two small things around that run:

- **The front door — `/operate`.** Says in plain words how the last run went, what waits for you and what the next one would do;
  then shows the report and the plan, both printed by dev-spec-driven's own CLI (`dev-spec run report`, `dev-spec run plan`), with
  the line that starts a run. With words — `/operate until the
  Google login works` — it finds that story or roadmap feature and shows the line that runs up to it. The line stays yours to type.
  `/operate check`, `all`, `history` and `verify` answer the rest: can a run go on alone tonight, where every project stands,
  how the past runs went, do a feature's checks pass.
- **The bell — a desktop notification.** When a run ends, or while an autopilot is on and Claude Code waits for you, a
  notification on this machine says so, in dev-spec's own words — and when Claude Code goes on by itself after a usage limit.

And one for any work, with or without dev-spec-driven:

- **The handover — `/handoff` and `/takeover`.** Before you change chat, session or model, `/handoff` writes where the work
  stands, what's left and the next step to `.handoff/LATEST.md` (git-ignored); in the new one, `/takeover` reads it and re-checks
  it against git before trusting it. Any other tool can read the file too.

- **Your corrections — `/learn`.** It finds what you keep correcting in past conversations and proposes a few rules; the ones you accept
  are followed by every new conversation, in every account of this machine.

It has no engine, no MCP server, no agents and no settings of its own: the run, its record, its stops and the agents that do the
work are dev-spec-driven's. It never approves, signs off, merges or pushes anything.

## Requirements

- Claude Code 2.1.139 or later (the hook is in exec form) — dev-spec-driven's autopilot needs 2.1.163 or later.
- dev-spec-driven **1.47.0 or later** (its `--autopilot run` and `dev-spec run`) — checked against dev-spec-driven 1.64.0.
  Stopping at a story or a feature (`/operate` with words) needs dev-spec-driven 1.60.0 or later; `/operate history` and the
  plan's time estimate need 1.61.0 or later.
  Without it, `/operate` says so; `/handoff`, `/takeover` and `/learn` work without it.
- `node` on PATH (Claude Code starts the hook with it, as it does dev-spec-driven's).

## Install

```
/plugin marketplace add linofcp007/dev-master-operator
/plugin install dev-master-operator@dev-master-operator-marketplace
```

On Claude Code 2.1.275 or later, one step: `/plugin install dev-master-operator --marketplace linofcp007/dev-master-operator`.

## Use

1. **`/operate`** in the project. It runs `dev-spec run report`, then `dev-spec run plan`, says in plain words what they mean for
   you — no tool terms, the things that need you first — and then shows both as printed: the last
   run (each feature's end, ticks, checkpoints passed unseen, decisions, its next step now) and the next one (the queue, the
   features skipped and why, the approval guard, whether dev-guardian's gate is one of the project's checks, the line to type and
   the watchdog line). **With words** — `/operate until the Google login works`, `/operate US-3`, `/operate up to the export` —
   it reads the plan's stops (each queued feature's stories still ahead, with their titles), picks the ONE story or roadmap feature
   the words name (two fit: it asks which; none: it lists them) and shows `dev-spec run plan … --until …` as printed, with the
   line that runs up to it: `/executeTask <feature> --autopilot until US-3` or `/executeTask --autopilot run until <feature>`.
   Your words never reach a command: only the feature's name or the story's id the plan printed does.
2. **Type the line yourself** — the one the plan prints: `/executeTask --autopilot run`, or `/executeTask --autopilot run away`
   (Claude's questions refused: it takes the reversible path and records it) when dev-spec-driven's approval guard is at ask or
   deny — at off, the guard's default, dev-spec-driven refuses `away`. It is dev-spec-driven's own command; `/operate` never types
   it, never schedules it and never starts a Claude Code process with it. A feature named `run` or `all` is typed before the flag.
3. **Walk away.** dev-spec-driven takes the queue one feature at a time (subagent execution: an implementer and a reviewer per
   task). The run ends at the end of the queue, after two features in a row with no task ticked (a feature that only re-verifies
   ticked tasks and ends done does not count), when a feature pauses for you while one of its agents is still running, or at
   **any** message you type.
4. **Back:** `/operate` again. Typing it ends a run that is still going (any message does); the report shows where it stopped.

**To look at a run without ending it**, run `dev-spec run report` in a second terminal, from the project's folder — with a plugin
install, `node "<dev-spec-driven's plugin folder>/cli/dev-spec.js" run report` (the runnable line dev-spec-driven's MCP server
names). It only reads the run's record, which grows as each feature ends: the features that ended so far, and each one's next step
now. A message typed in the session — `/operate` too — ends the run.

## `/operate check`, `all`, `history`, `verify`

The first word after `/operate` can choose something else to show (any other words name a stop, as above). Each one answers in plain
words first, for someone who does not program; the full text or the list comes after, whole:

- **`/operate check`** — can a run go on alone tonight? One line per item, each ok, not ok or unknown (unknown is never read as
  ok): features queued, the retry watchdog in this environment, the approval guard's level, files git has not committed, a run
  with no end recorded (it may still be on in another session), the free disk — and, when the shared data folder holds them (see
  below), this account's usage limits, the time it has left against the plan's estimate, and dev-guardian's last result on this
  project (ok only when it passed and the code has not changed since; problems there never stop a run, they wait for you before
  production). It fixes nothing; it says what needs you before you leave.
- **`/operate all [folder]`** — every project under a folder (the one that holds this project's, by default; two levels down,
  bounded): each one's features not done, its last run and its handover's next step. Written to `projects.json` when the shared
  data folder exists.
- **`/operate history`** — `dev-spec run report --history`: the last runs on this project, newest first, and the pace (minutes per
  task ticked) the plan's estimate uses.
- **`/operate verify [feature]`** — `dev-spec finish <feature> --run`, never with `--write`: the checks the project set, run and
  recorded; nothing merged or closed.

`check` and `all` run this plugin's script (`scripts/operate.js`, Node core only), which asks dev-spec-driven's own CLI and reads
git — it writes nothing in a project.

## The shared data folder — `~/.pdk/dados`

One local folder where tools on this machine leave what others may read — one JSON file per topic, each in the same envelope:
`{ "schema": "pdk.<topic>", "version": 1, "generatedAt": "<UTC>", "source": "<tool and version>", "description": "…", "data": {…} }`.
Another app (the PDK AI Hub, or any other you use later) creates the folder and publishes the accounts, their limits and the
capacity; dev-master-operator **never creates it** — without it, nothing is written — and reads only those files.

- **What it writes there:** `runs.json` — each run's end the bell showed (the project's folder, a hash of the session's id — never
  the id —, when, dev-spec's end notice), the last 50; `projects.json` — what `/operate all` found.
- **What it reads:** `accounts.json` and `capacity.json` (for `/operate check`), until the time each one says it is good for
  (`staleAfter`) — or, without one, for 35 minutes; and `security.json`, dev-guardian's last result on each project (counts and
  dates, no finding).
- **Never** a token, a key, a login, an e-mail or a conversation. Each write is atomic (a reader sees the old file or the new one),
  and a file there of another schema is left as it is.
- **Another folder:** set `DEV_MASTER_OPERATOR_DATA_DIR`.

## Waking after a usage limit — the per-launch watchdog line

A run survives a usage limit only if its turn keeps waiting for the limit to reset: Claude Code's retry watchdog does that. Start
the night's session with it, for that launch only:

PowerShell:

```powershell
try { $env:CLAUDE_CODE_RETRY_WATCHDOG='1'; $env:CLAUDE_CODE_RETRY_WATCHDOG_MAX_USAGE_LIMIT_WAIT_MS='21600000'; claude } finally { Remove-Item Env:CLAUDE_CODE_RETRY_WATCHDOG, Env:CLAUDE_CODE_RETRY_WATCHDOG_MAX_USAGE_LIMIT_WAIT_MS -ErrorAction SilentlyContinue }
```

POSIX shells:

```sh
CLAUDE_CODE_RETRY_WATCHDOG=1 CLAUDE_CODE_RETRY_WATCHDOG_MAX_USAGE_LIMIT_WAIT_MS=21600000 claude
```

- `21600000` ms is 6 hours: a weekly limit ends the run instead of keeping it waiting for days. The cap needs Claude Code
  2.1.301 or later — an older one ignores it and waits for the reset.
- **Per launch, never in `settings.json`.** Set there, it would make every session you open wait silently for hours at a limit.
  A PowerShell `$env:` variable lasts as long as its window, so the line sets both inside a `try` and removes them in its
  `finally`, which runs when that `claude` exits — Ctrl+C included: the window's next `claude` is an ordinary one. The POSIX line
  sets them for that one process only.
- Without the watchdog, Claude Code's auto-continue at a usage limit sends a prompt — and any prompt ends the run (the safe
  side). The watchdog at a real limit is unmeasured.
- The VS Code extension starts Claude Code itself: the line is for a session you start in a terminal.

## What each checkpoint loses

A feature's tasks are split into sections, each ending at a `**Checkpoint:**` where dev-spec-driven stops for you to look at the
work. Under `all` and `run` the agent does not stop there: it writes the checkpoint's summary and goes on. What you would have
checked at that point — the screens, the behaviour, the rulings made so far — you check afterwards, from the report, and nothing
waits for your word between sections. Every enforced gate still runs: phase approvals, the evidence gate, the approval guard,
finish's blockers. A merge, a push or a sign-off stays yours: that feature waits for you there — with `run`, the run goes on with
the next feature; with `all`, the autopilot ends there (a rule the agent follows, not a hook).

The full list is dev-spec-driven's:
[references/subagent-execution.md](https://github.com/linofcp007/dev-spec-driven/blob/main/skills/dev-spec-driven/references/subagent-execution.md)
→ More autonomy and The autopilot.

## Notifications

- **When a run ends.** dev-spec-driven writes an end notice — its own words, in the project's language for a run (the feature's
  for one feature) — when an autopilot ends in a session; in an interactive terminal it also rings the terminal itself. The
  operator's Stop hook shows that notice at the end of the turn, then deletes it: one notification per end, even when two hooks
  reach it at once. The hook runs in the background (it never delays a turn) on every surface where Claude Code runs Stop hooks —
  a terminal session and the VS Code extension alike. While dev-spec-driven is still deciding at that turn's end whether the run
  goes on, the hook waits for its answer — a look every quarter of a second, 12 s at most: the end notice → shown; the run going
  on → nothing.
- **While a run waits for you.** An autopilot on in the session and Claude Code waiting for you (a permission prompt, an MCP
  form or a link an MCP server asks you to open, a background session's question, a usage limit that reset while the computer
  slept — the run stopped at the limit and Claude Code waits for your Enter —, Claude Code giving up its wait for a usage limit to
  reset, or about a minute of idle in a terminal):
  "The dev-spec autopilot is on in this Claude Code session, and Claude Code is waiting for you." — in your system's language
  (English, Portuguese, Spanish). The same moments also show an end notice the Stop hook did not reach in time.
- **When Claude Code goes on after a usage limit** by itself, with an autopilot on: "The dev-spec autopilot goes on: Claude Code
  resumed this session after the usage limit."
- **What it relies on.** Two files dev-spec-driven keeps per session in the OS temp folder: the autopilot's grant (while it is on)
  and the end notice (its text, at most 1 KB). dev-spec-driven writes the end notice **before** it removes the grant, rewrites the
  grant when the run goes on, and removes the session's end notice whenever you type in that session. The operator reads the
  notice's text and the grant's existence — never anything else of dev-spec-driven's.
- **How.** Windows: Windows PowerShell's built-in toast (Windows 10 / 11; no module, no script file, no policy change). macOS:
  `osascript`. Linux: `notify-send` when it is installed. Each started by its full path, the text passed as data, never as code.
- **Nothing leaves this machine** — no service, no account, no network (`plugin.json` declares no host). Focus Assist or Do Not
  Disturb may hide a notification.
- **Cost in your other sessions** (the plugin is user-wide): at each turn's end (in the background) and each time Claude Code waits
  for you, one Node start and two file checks in the temp folder. Nothing is written, nothing else is loaded, nothing waits.

## The handover — `/handoff` and `/takeover`

A new chat, a new session, another model or another tool starts blind. Two commands carry the work across — both yours to type
(Claude never runs them on its own), both instructions to the model with no code of their own.

- **`/handoff [note]`** in the session that ends. It reads git with read-only calls (the branch, HEAD, the dirty files, the
  worktrees, the unpushed commits, the stash count) and writes `.handoff/LATEST.md` in the main worktree: what this is, where
  it's at, what's left, the ONE next step, your decisions (what you allowed and what you refused, in your words, dated), what was
  verified (command → result, commit) and what was only claimed, the anchors, what still runs (by id or path) and the commands
  that read the live state. With dev-spec-driven it records each in-flight feature's `dev-spec next-action <feature>` — the
  command, never a copy of its answer: dev-spec-driven stays the record of the spec state. An earlier `LATEST.md` is kept, renamed
  to its own date and time. It writes nothing else, and ends with the line to paste into the next session or another tool:
  `Read .handoff/LATEST.md and take over: re-check its anchors before trusting it.`
- **`/takeover [path]`** in the new session. It reads the handover (or the file you name), then re-checks it before trusting it:
  the branch, HEAD, the dirty files and the worktrees against its anchors, and what came after its HEAD; a verified item whose
  commit moved becomes "claimed (moved since)"; dev-spec's next-action wins over the handover on spec state. It re-runs only the
  cheapest check the next step needs and asks before a long one. It reports in four lines and goes on with the next step when it
  is local and reversible; otherwise it asks.
- **What never carries over: a permission.** An approval, an autopilot or away grant, a yes to push, merge, tag, release or
  delete — the handover records each as history, and the new session asks you again. A security finding is never accepted on a
  ruling the handover records.
- **The file.** Plain Markdown — headings in English, the text in your conversation's language — that any tool or model can read.
  `.handoff/` holds a `.gitignore` with `*`, so nothing in it is ever committed. No secret goes into it (tokens, keys, `.env`
  values), nor a whole diff or log — their paths. Delete the folder when you no longer need it.

## Your corrections — `/learn`

You type `/learn` when you want it: it never runs by itself. A number is how many days to look at (`/learn 60`; 30 without one).

1. **It collects.** What you typed in every Claude Code account of this machine and reads like a correction: "I already told you", "not
   that", "from now on", what you wrote after stopping Claude or refusing an action. Only what you typed counts: no tool result,
   pasted text, hook or agent. A message that speaks of a password, a token or a key is left out whole, and only counted; e-mails, long
   numbers and anything shaped like a key are cut from the others.
2. **It proposes** at most five rules, each with how many times you said it, in how many conversations, and a quote with its date. The
   script counts them from your messages. A rule needs two conversations, or one message where you said it as a rule.
3. **You say yes or no to each one.** One that touches permissions, publishing, deleting or security is read to you again first.
4. **The ones you accept** go into the `CLAUDE.md` of every account, in one marked section; the rest of the file stays as it was, and
   a copy of it is kept first. They count from the next conversation. What you refused is not proposed again.

`/learn list` shows the rules in force, `/learn remove <rule>` takes one out. A `CLAUDE.md` that is a link, or in another encoding, is
left alone, and it says so. If you wrote lines of your own inside the section, they stay when the last rule goes. 15 rules at most, because each one is read in every conversation. In `~/.dev-master-operator/` it keeps
the ids of the last messages found (no text), what you refused, and the last ten copies of each `CLAUDE.md`.

It finds corrections by their words, in English, Portuguese and Spanish, so some are missed. A password made of plain letters, in a
message where no word says that it is one, can't be recognised.

## Stated limits

- **Measured headless, not in the VS Code extension itself** (Claude Code 2.1.335, a session hosted through the Agent SDK — as
  the VS Code extension hosts Claude Code). Notification `idle_prompt` never fired in 79 s and 100 s of idle — which is why a run's
  end rings from the Stop hook. This plugin's background Stop hook fired at each turn's end and showed a planted end notice; with
  the grant on, it waited and showed a notice written a second after the turn ended. `permission_prompt` fired about 6.5 s after
  a permission request. So in VS Code the "waiting" notification comes at a permission prompt or an MCP form, not from idle; in a
  terminal `idle_prompt` is documented (about a minute) and unmeasured here.
- **An end decided late.** If dev-spec-driven decides the end more than 12 s after the turn ended, the Stop hook has stopped
  waiting: the notice is shown at that session's next notification — or never, if you type first (typing removes it; you are
  there anyway).
- **The terminal ring (OSC 9) in Windows Terminal** — dev-spec's, at a run's end: unmeasured.
- **macOS and Linux notifications** are built but unmeasured. Any notification depends on the OS's settings.
- **A one-shot `claude -p`** kills any background hook still running at its teardown (Claude Code's documentation): a `-p`
  session that exits when the run ends may never ring. **A background session** (`claude --bg`): whether the background Stop hook
  gets to ring there is unmeasured.
- **A closed terminal ends the run.** A machine that sleeps: the session waits and resumes on wake (unmeasured).
- **The hook fails silent.** If Node can't start, or the notifier is missing, fails or hangs (8 s), there is no notification.
- **A prompt from Claude's own command.** A prompt that a command Claude runs posts into its own session reads as typed to
  dev-spec-driven and can start a run (dev-spec-driven states it; the same reach as a grant file written by hand).
- **The run's own limits** (dev-spec-driven's, stated in its docs): only a line you type starts a run, but a new Claude Code process
  the agent starts through its shell (`claude -p`, `claude --bg`) looks typed — and with `run` that reaches the whole runnable
  roadmap; a grant file the agent writes itself pushes it across checkpoints (no enforced gate is loosened); your own line is refused
  while a task is scheduled in the session; auto-continue at a usage limit ends a run; a feature never runs in the same run as a
  feature it depends on; features on another feature's branch wait for you; the run record is the last run's, git-ignored, a
  report — not evidence.
- **No signal when a wait starts.** Claude Code fires no hook when a usage-limit wait begins, nor for a turn that runs long
  (its hooks documentation): the bell rings when the wait ends — resumed, given up or waiting for your Enter — not when it starts.
  A run stuck without progress is dev-spec-driven's to end (its stall and no-progress stops ring the end notice).
- **`runs.json` between two sessions.** Two runs that end in the same instant take turns (a short lock beside the file). An entry
  can still be lost if another process keeps that lock, or the file open, for more than about two seconds (the toasts still ring).
- **`/operate check`'s time left** is the other app's estimate, against dev-spec's estimate from past runs — both guesses.
- **A handover is the old session's word.** `/takeover` re-checks what git and dev-spec-driven can answer; the rest — the
  decisions, what is left, the next step — is what the old session wrote: context, never proof or permission. It is written by the
  model following `/handoff`'s rules, not by code: nothing checks it mechanically. One `LATEST.md` per repository: a later
  `/handoff` keeps the earlier one under its date and time.

## Uninstall

```
/plugin uninstall dev-master-operator@dev-master-operator-marketplace
/plugin marketplace remove dev-master-operator-marketplace
```

It changes no settings. The rules `/learn` wrote stay in each `CLAUDE.md` until you remove them (`/learn remove`, or the marked section by hand), and its own
folder is `~/.dev-master-operator/`. The only files it writes are the handovers you ask for — `.handoff/` in your projects, git-ignored:
delete the folder when you no longer need it — and, only where the shared data folder exists, its `runs.json` and
`projects.json` there. The only others it touches are dev-spec's end notices in the OS temp folder, deleted once shown.

## Development

Node core only, no dependencies, no build. The tests run on your machine — `npm test` (each test file in its own hermetic process)
and `npm run test:docker` (the same suite in Linux containers, with your local Docker). Maintainer notes: [CLAUDE.md](CLAUDE.md).

## License

MIT — see [LICENSE](LICENSE).

## Português

O dev-master-operator é uma porta de entrada e uma campainha para a execução em piloto automático do
[dev-spec-driven](https://github.com/linofcp007/dev-spec-driven) no Claude Code, e uma passagem de testemunho entre sessões,
chats ou modelos. Precisa do dev-spec-driven 1.47.0 ou mais recente (verificado com o 1.64.0; parar numa história ou numa feature, com o `/operate` seguido de palavras, precisa do 1.60.0; o `/operate history` e a estimativa de tempo do plano, do 1.61.0) para o `/operate` e a campainha; o
`/handoff`, o `/takeover` e o `/learn` funcionam sem ele. O dev-spec-driven 1.47.0 consegue percorrer o roadmap de um projeto sem ninguém a
ver: escreves `/executeTask --autopilot run` (`/executeTask --autopilot run away` quando o guarda de aprovações dele está em ask
ou deny — em off, o valor por omissão, o `away` é recusado) e ele trata, uma de cada vez, das features cujas tarefas aprovaste. Duas features seguidas sem uma tarefa marcada terminam a execução (uma feature que só volta
a verificar tarefas já marcadas e termina como done não conta). O operador acrescenta duas coisas à volta dessa execução, e uma
terceira para qualquer trabalho:

- **`/operate`** — diz em linguagem simples como correu a última execução, o que está à tua espera e o que faria a próxima; depois
  mostra, por inteiro, o relatório e o plano, ambos impressos pela própria CLI do
  dev-spec-driven (`dev-spec run report`, `dev-spec run plan`), com a linha que a inicia. Com palavras — `/operate até o login
  com Google funcionar`, `/operate US-3` — encontra essa história ou feature do roadmap no plano (se duas servirem, pergunta qual)
  e mostra a linha que corre até lá. Essa linha és tu que a escreves: o
  `/operate` nunca a escreve, nunca a agenda e nunca abre um processo do Claude Code com ela. Escrever o `/operate` (ou qualquer
  mensagem) termina uma execução em curso. A primeira palavra pode escolher outra coisa, sempre com a resposta em linguagem simples
  primeiro e o texto completo a seguir: `/operate check` (pode uma execução
  continuar sozinha esta noite? — cada ponto ok, não ok ou desconhecido, e desconhecido nunca conta como ok: features na fila,
  watchdog, nível do guarda de aprovações, ficheiros por fazer commit, uma execução sem fim registado, disco livre e, com a pasta de
  dados partilhada, os limites desta conta, o tempo que lhe resta contra a estimativa do plano e o último resultado do dev-guardian
  neste projeto, que nunca impede a execução; não corrige nada),
  `/operate all [pasta]` (todos os projetos de uma pasta, dois níveis abaixo: features por acabar, última execução, próximo
  passo da passagem de testemunho), `/operate history` (as últimas execuções e o ritmo, do `dev-spec run report --history`) e
  `/operate verify [feature]` (`dev-spec finish <feature> --run`, nunca com `--write`: corre as verificações do projeto, não
  fecha nada).
- **A campainha** — uma notificação no ambiente de trabalho deste computador quando uma execução termina (o aviso de fim do
  dev-spec, nas palavras dele, na língua do projeto numa execução e na da feature numa só feature) ou enquanto o piloto
  automático está ligado e o Claude Code está à tua espera (em português, inglês ou espanhol, conforme o idioma do sistema). O fim
  toca a partir de um hook Stop que corre em segundo plano no fim de cada turno (nunca o atrasa), no terminal e na extensão do VS
  Code: se o dev-spec ainda está a decidir se a execução continua, o hook espera pela resposta (12 s no máximo). Conta com uma
  ordem do dev-spec-driven: o aviso de fim é escrito ANTES de a concessão do piloto automático ser removida, a concessão é
  reescrita quando a execução continua, e o aviso é apagado sempre que escreves nessa sessão. Windows: a notificação do Windows
  PowerShell, sem módulos nem ficheiros de script; macOS: `osascript`; Linux: `notify-send`. Nada sai deste computador: sem
  serviço, sem conta, sem rede. Também toca quando o Claude Code continua sozinho depois de um limite de utilização, com o piloto
  automático ligado ("O dev-spec autopilot continua: o Claude Code retomou esta sessão depois do limite de uso.").
- **A pasta de dados partilhada — `~/.pdk/dados`** — uma pasta local onde as ferramentas deste computador deixam o que outras
  podem ler: um ficheiro JSON por tema, todos no mesmo envelope (`schema`, `version`, `generatedAt` em UTC, `source`,
  `description`, `data`). Quem a cria é outra aplicação (o PDK AI Hub, ou outra que venhas a usar), que publica as contas, os
  limites e a capacidade; o dev-master-operator nunca a cria — sem ela, não escreve nada. Lá escreve o `runs.json` (cada fim de
  execução que a campainha mostrou: a pasta do projeto, um hash do id da sessão — nunca o id —, quando, e o aviso do dev-spec; os
  últimos 50) e o `projects.json` (o que o `/operate all` encontrou); lê o `accounts.json` e o `capacity.json` até à hora que cada
  um diz (`staleAfter`) ou, sem ela, durante 35 minutos, e o `security.json` (o último resultado do dev-guardian em cada projeto, só
  contagens e datas). Nunca tokens, chaves, logins, e-mails ou conversas. Outra pasta: `DEV_MASTER_OPERATOR_DATA_DIR`.
- **A passagem de testemunho — `/handoff` e `/takeover`** — antes de mudares de chat, de sessão ou de modelo, o
  `/handoff [nota]` lê o git só com comandos de leitura (branch, HEAD, ficheiros alterados, worktrees, commits por enviar, número
  de stashes) e escreve `.handoff/LATEST.md` na worktree principal: o que é, onde está, o que falta, UM próximo passo, as tuas
  decisões (o que permitiste e o que recusaste, com as tuas palavras e a data), o que foi verificado (comando → resultado, commit)
  e o que só foi afirmado, as âncoras, o que ainda corre (por id ou caminho) e os comandos que leem o estado vivo. Com o
  dev-spec-driven, regista o `dev-spec next-action <feature>` de cada feature em curso — o comando, nunca uma cópia da resposta.
  Um `LATEST.md` anterior fica guardado com a data e a hora dele. No fim imprime a linha a colar na sessão seguinte ou noutra
  ferramenta: `Read .handoff/LATEST.md and take over: re-check its anchors before trusting it.` Na sessão nova, o
  `/takeover [caminho]` lê-o e volta a verificar antes de confiar: branch, HEAD, ficheiros alterados e worktrees contra as
  âncoras; um item verificado cujo commit mudou passa a "afirmado (mudou desde então)"; o next-action do dev-spec vale mais do que
  a passagem no estado das specs; só a verificação mais barata de que o próximo passo precisa, e pergunta antes de uma longa.
  Nunca herda uma permissão: uma aprovação, uma concessão de piloto automático ou away, um sim a push, merge, tag, release ou
  apagar ficam registados como história e a sessão nova pergunta-te outra vez; uma falha de segurança nunca é aceite por uma
  decisão herdada. A pasta `.handoff/` tem um `.gitignore` com `*`: nada dela vai para um commit. Nunca leva segredos (tokens,
  chaves, valores do `.env`) nem diffs ou logs inteiros — os caminhos deles. Markdown simples: qualquer ferramenta o lê.
- **As tuas correções — `/learn`** — só quando o escreves. Procura, nas conversas dos últimos 30 dias de todas as contas do Claude Code
  deste computador, o que tu escreveste e parece uma correção ("já te disse", "não é isso", "a partir de agora"). Uma mensagem que
  fale de uma palavra-passe, de um token ou de uma chave fica toda de fora, só contada. Propõe no máximo cinco regras, cada uma com quantas vezes o disseste
  e uma citação, e tu dizes sim ou não a cada uma. As que aceitas ficam no `CLAUDE.md` de todas as contas, numa secção marcada, e
  valem a partir da conversa seguinte; o resto do ficheiro fica igual, com uma cópia guardada antes. As que recusas não voltam a
  ser propostas. `/learn list` mostra as regras, `/learn remove <regra>` tira uma. São 15 no máximo.

Não tem motor, nem servidor MCP, nem agentes, nem definições próprias; nunca aprova, assina, faz merge ou push.

**Ver uma execução sem a terminar:** num segundo terminal, na pasta do projeto, corre `dev-spec run report` (numa instalação do
plugin: `node "<pasta do plugin dev-spec-driven>/cli/dev-spec.js" run report`, a linha que o servidor MCP do dev-spec-driven
indica). Só lê o registo da execução, que cresce à medida que cada feature termina. Uma mensagem escrita na sessão — também o
`/operate` — termina a execução.

**Acordar depois de um limite de utilização:** arranca a sessão da noite com o watchdog do Claude Code, só nesse arranque
(PowerShell: `try { $env:CLAUDE_CODE_RETRY_WATCHDOG='1'; $env:CLAUDE_CODE_RETRY_WATCHDOG_MAX_USAGE_LIMIT_WAIT_MS='21600000'; claude } finally { Remove-Item Env:CLAUDE_CODE_RETRY_WATCHDOG, Env:CLAUDE_CODE_RETRY_WATCHDOG_MAX_USAGE_LIMIT_WAIT_MS -ErrorAction SilentlyContinue }`).
Uma variável `$env:` do PowerShell dura enquanto a janela estiver aberta: por isso a linha define as duas dentro de um `try` e
remove-as no `finally`, que corre quando esse `claude` termina — também com Ctrl+C —, e o `claude` seguinte nessa janela é um
arranque normal. O teto de 6 h (`21600000` ms) precisa do Claude Code 2.1.301 ou mais recente — um mais antigo ignora-o e espera
pela reposição do limite. Nunca no `settings.json`: aí, todas as sessões ficariam horas à espera num limite, sem aviso. Sem
watchdog, o auto-continue do Claude Code envia uma mensagem — e qualquer mensagem termina a execução.

**O que cada checkpoint perde:** com `all` e `run`, o agente escreve o resumo do checkpoint e continua; o que verias nesse
ponto, vês depois, no relatório. Todos os gates continuam a valer; merge, push e assinatura continuam teus. A lista completa está
no `references/subagent-execution.md` do dev-spec-driven (More autonomy, The autopilot).

**Limites declarados:** medido sem interface, num anfitrião do Agent SDK (como a extensão do VS Code aloja o Claude Code): o
`idle_prompt` não disparou em 79 s nem em 100 s de inatividade, e o hook Stop em segundo plano disparou no fim de cada turno e
mostrou o aviso — também um aviso escrito um segundo depois do fim, com a concessão ligada; na própria extensão não foi medido. No
VS Code, a notificação "à tua espera" chega num pedido de permissão ou num formulário MCP, não pela inatividade. Um fim que o
dev-spec decida mais de 12 s depois do fim do turno toca na notificação seguinte dessa sessão (ou nunca, se escreveres antes). No
terminal o `idle_prompt` está documentado mas não foi medido aqui, tal como o OSC 9 no Windows Terminal, as notificações no macOS
e no Linux, e uma sessão em segundo plano (`claude --bg`). Um `claude -p` mata os hooks em segundo plano que ainda correm quando
termina (documentação do Claude Code): um `-p` que sai no fim da execução pode nunca tocar. Um terminal fechado termina a
execução. Uma mensagem que um comando corrido pelo Claude envie para a própria sessão chega ao dev-spec-driven como escrita por ti
e pode iniciar uma execução (o dev-spec-driven declara-o; o mesmo alcance de um ficheiro de concessão escrito à mão). Os limites
da própria execução (um processo novo do Claude Code que o agente abra parece escrito por ti; um ficheiro de concessão escrito
pelo agente atravessa checkpoints sem soltar nenhum gate) são os do dev-spec-driven, descritos na documentação dele. Uma
passagem de testemunho é a palavra da sessão antiga: o `/takeover` volta a verificar o que o git e o dev-spec-driven sabem
responder; o resto (decisões, o que falta, o próximo passo) é contexto, nunca prova nem permissão — escrito pelo modelo segundo as
regras do `/handoff`, sem código que o verifique. O Claude Code não dispara nenhum hook quando começa uma espera por um limite
de utilização, nem num turno que se arrasta (documentação dele): a campainha toca quando a espera acaba, não quando começa. Duas
execuções que acabem no mesmo instante escrevem no `runs.json` uma de cada vez; uma entrada só se pode perder se outro programa
prender o ficheiro mais de cerca de dois segundos (as notificações tocam na mesma). O tempo que resta, no `/operate check`, é a estimativa da outra aplicação contra a do dev-spec — duas estimativas.

**Desinstalar:** `/plugin uninstall dev-master-operator@dev-master-operator-marketplace` e
`/plugin marketplace remove dev-master-operator-marketplace`. As regras do `/learn` ficam em cada `CLAUDE.md` até as tirares
(`/learn remove`), e a pasta dele é `~/.dev-master-operator/`. Não muda definições; os únicos ficheiros que escreve são as
passagens de testemunho que pedes (`.handoff/` nos teus projetos, fora do git — apaga a pasta quando já não precisares dela) e,
só onde a pasta de dados partilhada existe, o `runs.json` e o `projects.json` dela.

Testes locais, sem CI: `npm test` e `npm run test:docker`.
