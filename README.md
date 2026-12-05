# dev-master-operator

A front door and a bell over [dev-spec-driven](https://github.com/linofcp007/dev-spec-driven)'s autopilot run, for Claude Code.

dev-spec-driven 1.47.0 can run a project's roadmap unattended: you type `/executeTask --autopilot run away`, and it works through
the features whose tasks you approved, one at a time, while you are away. dev-master-operator adds two small things around that
run and nothing else:

- **The front door — `/operate`.** Shows the last run's report and the plan for the next one, both printed by dev-spec-driven's
  own CLI (`dev-spec run report`, `dev-spec run plan`), with the line that starts a run. The line stays yours to type.
- **The bell — a desktop notification.** When a run ends, or while an autopilot is on and Claude Code waits for you, a
  notification on this machine says so, in dev-spec's own words.

It has no engine, no MCP server, no agents and no settings of its own: the run, its record, its stops and the agents that do the
work are dev-spec-driven's. It never approves, signs off, merges or pushes anything.

## Requirements

- Claude Code 2.1.139 or later (the hook is in exec form) — dev-spec-driven's autopilot needs 2.1.163 or later.
- dev-spec-driven **1.47.0 or later** (its `--autopilot run` and `dev-spec run`). Without it, `/operate` says so.
- `node` on PATH (Claude Code starts the hook with it, as it does dev-spec-driven's).

## Install

```
/plugin marketplace add linofcp007/dev-master-operator
/plugin install dev-master-operator@dev-master-operator-marketplace
```

On Claude Code 2.1.275 or later, one step: `/plugin install dev-master-operator --marketplace linofcp007/dev-master-operator`.

## Use

1. **`/operate`** in the project. It runs `dev-spec run report`, then `dev-spec run plan`, and shows both as printed: the last
   run (each feature's end, ticks, checkpoints passed unseen, decisions, its next step now) and the next one (the queue, the
   features skipped and why, the approval guard, whether dev-guardian's gate is one of the project's checks, the line to type and
   the watchdog line).
2. **Type the line yourself:** `/executeTask --autopilot run away` — or `/executeTask --autopilot run` to stay at hand. It is
   dev-spec-driven's own command; `/operate` never types it, never schedules it and never starts a Claude Code process with it.
   A feature named `run` or `all` is typed before the flag.
3. **Walk away.** dev-spec-driven takes the queue one feature at a time (subagent execution: an implementer and a reviewer per
   task). The run ends at the end of the queue, after two features in a row with no task ticked, when a feature pauses for you
   while one of its agents is still running, or at **any** message you type.
4. **Back:** `/operate` again. Typing it ends a run that is still going (any message does); the report shows where it stopped.

## Waking after a usage limit — the per-launch watchdog line

A run survives a usage limit only if its turn keeps waiting for the limit to reset: Claude Code's retry watchdog does that. Start
the night's session with it, for that launch only:

PowerShell:

```powershell
$env:CLAUDE_CODE_RETRY_WATCHDOG='1'; $env:CLAUDE_CODE_RETRY_WATCHDOG_MAX_USAGE_LIMIT_WAIT_MS='21600000'; claude
```

POSIX shells:

```sh
CLAUDE_CODE_RETRY_WATCHDOG=1 CLAUDE_CODE_RETRY_WATCHDOG_MAX_USAGE_LIMIT_WAIT_MS=21600000 claude
```

- `21600000` ms is 6 hours: a weekly limit ends the run instead of keeping it waiting for days.
- **Per launch, never in `settings.json`.** Set there, it would make every session you open wait silently for hours at a limit.
  In PowerShell the two variables stay set in that window: close it (or run `Remove-Item Env:CLAUDE_CODE_RETRY_WATCHDOG*`) before
  you use it for an ordinary session.
- Without the watchdog, Claude Code's auto-continue at a usage limit sends a prompt — and any prompt ends the run (the safe
  side). The watchdog at a real limit is unmeasured.
- The VS Code extension starts Claude Code itself: the line is for a session you start in a terminal.

## What each checkpoint loses

A feature's tasks are split into sections, each ending at a `**Checkpoint:**` where dev-spec-driven stops for you to look at the
work. Under `all` and `run` the agent does not stop there: it writes the checkpoint's summary and goes on. What you would have
checked at that point — the screens, the behaviour, the rulings made so far — you check afterwards, from the report, and nothing
waits for your word between sections. Every enforced gate still runs: phase approvals, the evidence gate, the approval guard,
finish's blockers. A merge, a push or a sign-off stays yours: the run stops and waits there (a rule the agent follows, not a hook).

The full list is dev-spec-driven's:
[references/subagent-execution.md](https://github.com/linofcp007/dev-spec-driven/blob/main/skills/dev-spec-driven/references/subagent-execution.md)
→ More autonomy and The autopilot.

## Notifications

- **When a run ends.** dev-spec-driven writes an end notice — its own words, in the feature's language — when an autopilot ends
  in a session; in an interactive terminal it also rings the terminal itself. The operator's hook shows that notice the next time
  Claude Code waits for you in that session (a permission prompt, an MCP form, a background session's question, or about a minute
  of idle after the end in a terminal), then deletes it: one notification per end, even when two arrive at once.
- **While a run waits for you.** An autopilot on in the session and Claude Code waiting for you: "The dev-spec autopilot is on in
  this Claude Code session, and Claude Code is waiting for you." — in your system's language (English, Portuguese, Spanish).
- **How.** Windows: Windows PowerShell's built-in toast (Windows 10 / 11; no module, no script file, no policy change). macOS:
  `osascript`. Linux: `notify-send` when it is installed. Each started by its full path, the text passed as data, never as code.
- **Nothing leaves this machine** — no service, no account, no network (`plugin.json` declares no host). Focus Assist or Do Not
  Disturb may hide a notification.
- **Cost in your other sessions** (the plugin is user-wide): when Claude Code waits for you, one Node start and two file checks in
  the temp folder. Nothing is written, nothing else is loaded.

## Stated limits

- **The VS Code extension: no notification when a run simply ends (measured headless; the extension itself unmeasured).** In a
  session hosted through the Agent SDK — as the VS Code extension hosts Claude Code — Notification `idle_prompt` never fired in 79 s
  and 100 s of idle (two runs, Claude Code 2.1.335), while `permission_prompt` fired about 6.5 s after a permission request and
  this plugin's hook showed the planted end notice. So in VS Code the bell rings while a run waits on a permission prompt, but a
  run that ends rings nothing until the next permission prompt of that session — and dev-spec's terminal ring never shows there
  either. In a terminal session `idle_prompt` is documented (about 60 s after the end); unmeasured here.
- **The terminal ring (OSC 9) in Windows Terminal** — dev-spec's, at a run's end: unmeasured.
- **macOS and Linux notifications** are built but unmeasured. Any notification depends on the OS's settings.
- **A notice you did not see in time** (you typed before any notification came) is shown at that session's next notification —
  late, but about that session's last run. dev-spec removes a stale notice when you type a new autopilot line.
- **A background session** (`claude --bg`) rings nothing at its end.
- **A closed terminal ends the run.** A machine that sleeps: the session waits and resumes on wake (unmeasured).
- **The hook fails silent.** If Node can't start, or the notifier is missing, fails or hangs (8 s), there is no notification.
- **The run's own limits** (dev-spec-driven's, stated in its docs): only a line you type starts a run, but a new Claude Code process
  the agent starts through its shell (`claude -p`, `claude --bg`) looks typed — and with `run` that reaches the whole runnable
  roadmap; a grant file the agent writes itself pushes it across checkpoints (no enforced gate is loosened); your own line is refused
  while a task is scheduled in the session; auto-continue at a usage limit ends a run; a feature never runs in the same run as a
  feature it depends on; features on another feature's branch wait for you; the run record is the last run's, git-ignored, a
  report — not evidence.

## Uninstall

```
/plugin uninstall dev-master-operator@dev-master-operator-marketplace
/plugin marketplace remove dev-master-operator-marketplace
```

It leaves nothing behind: it changes no settings and writes no file. The only files it touches are dev-spec's end notices in the
OS temp folder, deleted once shown.

## Development

Node core only, no dependencies, no build. The tests run on your machine — `npm test` (each test file in its own hermetic process)
and `npm run test:docker` (the same suite in Linux containers, with your local Docker). Maintainer notes: [CLAUDE.md](CLAUDE.md).

## License

MIT — see [LICENSE](LICENSE).

## Português

O dev-master-operator é uma porta de entrada e uma campainha para a execução em piloto automático do
[dev-spec-driven](https://github.com/linofcp007/dev-spec-driven) no Claude Code. O dev-spec-driven 1.47.0 consegue percorrer o
roadmap de um projeto sem ninguém a ver: escreves `/executeTask --autopilot run away` e ele trata, uma de cada vez, das features
cujas tarefas aprovaste. O operador acrescenta só duas coisas:

- **`/operate`** — mostra o relatório da última execução e o plano da próxima, ambos impressos pela própria CLI do
  dev-spec-driven (`dev-spec run report`, `dev-spec run plan`), com a linha que a inicia. Essa linha és tu que a escreves: o
  `/operate` nunca a escreve, nunca a agenda e nunca abre um processo do Claude Code com ela. Escrever o `/operate` (ou qualquer
  mensagem) termina uma execução em curso.
- **A campainha** — uma notificação no ambiente de trabalho deste computador quando uma execução termina (o aviso de fim do
  dev-spec, nas palavras dele e na língua da feature) ou enquanto o piloto automático está ligado e o Claude Code está à tua espera
  (em português, inglês ou espanhol, conforme o idioma do sistema). Windows: a notificação do Windows PowerShell, sem módulos nem
  ficheiros de script; macOS: `osascript`; Linux: `notify-send`. Nada sai deste computador: sem serviço, sem conta, sem rede.

Não tem motor, nem servidor MCP, nem agentes, nem definições próprias; nunca aprova, assina, faz merge ou push.

**Acordar depois de um limite de utilização:** arranca a sessão da noite com o watchdog do Claude Code, só nesse arranque
(PowerShell: `$env:CLAUDE_CODE_RETRY_WATCHDOG='1'; $env:CLAUDE_CODE_RETRY_WATCHDOG_MAX_USAGE_LIMIT_WAIT_MS='21600000'; claude`).
Nunca no `settings.json`: aí, todas as sessões ficariam horas à espera num limite, sem aviso. Sem watchdog, o auto-continue do
Claude Code envia uma mensagem — e qualquer mensagem termina a execução.

**O que cada checkpoint perde:** com `all` e `run`, o agente escreve o resumo do checkpoint e continua; o que verias nesse
ponto, vês depois, no relatório. Todos os gates continuam a valer; merge, push e assinatura continuam teus. A lista completa está
no `references/subagent-execution.md` do dev-spec-driven (More autonomy, The autopilot).

**Limites declarados:** na extensão do VS Code (um anfitrião do Agent SDK) o `idle_prompt` não disparou em 79 s nem em 100 s de
inatividade (medido sem interface), enquanto o `permission_prompt` disparou e o hook mostrou o aviso — por isso aí a campainha toca
enquanto a execução espera por uma permissão, mas não quando ela simplesmente termina; no terminal o `idle_prompt` está
documentado mas não foi medido aqui, tal como o OSC 9 no Windows Terminal e as notificações no macOS e no Linux. Uma sessão em
segundo plano (`claude --bg`) não toca no fim. Um terminal fechado termina a execução. Os limites da própria execução (um
processo novo do Claude Code que o agente abra parece escrito por ti; um ficheiro de concessão escrito pelo agente atravessa
checkpoints sem soltar nenhum gate) são os do dev-spec-driven, descritos na documentação dele.

**Desinstalar:** `/plugin uninstall dev-master-operator@dev-master-operator-marketplace` e
`/plugin marketplace remove dev-master-operator-marketplace`. Não deixa nada: não muda definições nem escreve ficheiros.

Testes locais, sem CI: `npm test` e `npm run test:docker`.
