// The prose: no text steers toward pull requests or CI; /operate is a user-only prose command that never starts a run; the README's
// promises (the line to type, the per-launch watchdog line, the limits, uninstall).
"use strict";

const fs = require("fs");
const path = require("path");
const H = require("./harness.js");
const { ok, eq } = H;

const read = (...p) => fs.readFileSync(path.join(H.ROOT, ...p), "utf8").replace(/\r\n/g, "\n");
// a text with every run of white space one space (a sentence pinned whole reads the same however it is wrapped)
const flat = (t) => t.replace(/\s+/g, " ");

// ---- the owner's rule: no user-facing text steers toward PRs or CI (CHANGELOG.md exempt: it is history) ---------------------------
// The reader is dev-spec-driven's (mcp/tests/17-docs.js, the same owner's rule): negations are dropped before matching — `no` is
// the English / Spanish negator ("no PRs", "(no CI)") or the European-Portuguese contraction em+o ("no PR" = IN the PR); a plural
// is always a negation, a singular `no PR` / `no CI` only after punctuation or at a line start; never / not / without / sem / sin /
// nunca / nem / ni / não may sit up to 3 words before the noun, but no window word may invert it ("never skip opening a PR").
// PT prose (the README's `## Português` part) is read as PT: there `no` is always em+o.
const negWord = String.raw`(?:\s+(?!(?:skip|bypass|forg[eo]t|ignor|omit|avoid|disabl|remov|circumvent|unless|until|before|without|salt[aeo]|esquec|olvid|evit|desativ|desactiv|contorn|antes))[A-Za-zÀ-ÿ0-9'’-]+)`;
const negWindow = String.raw`\b(?:not|never|without|sem|sin|nunca|nem|ni|não|neither|nor)${negWord}{0,3}?\s+(?:PRs?|pull requests?|CI(?!\s+gate))\b`;
const negTail = (no) => String.raw`(?:\s*(?:,|or|and|nor|ou|o|e|y)\s*${no ? String.raw`(?:no\s+)?` : ""}(?:paid\s+)?CI\b)?`;
const negations = [String.raw`\bno\s+(?:PRs|pull requests)\b`, String.raw`(?<![A-Za-zÀ-ÿ0-9_]\s*)\bno\s+(?:paid\s+)?(?:PR|pull request|CI)\b`, negWindow]
  .map((r) => new RegExp(r + negTail(true), "gi"));
const dropNegations = (t) => negations.reduce((s, re) => s.replace(re, ""), t);
const ptNegation = new RegExp(negWindow + negTail(false), "gi");
const ptNoRe = /(?<![\p{L}\p{N}_])[Nn]os?\s+(?:PRs?|[Pp]ull [Rr]equests?|CI)\b/u;
const PR = "(?:PR|[Pp]ull [Rr]equest)";
const steersRe = new RegExp([
  String.raw`\b(?:[Oo]pen|[Cc]reate|[Ss]ubmit|[Rr]aise|[Ff]ile)(?:s|ed|ing)?\b[^.\n]{0,20}?\b${PR}s?\b`,
  String.raw`\b(?:abr(?:e|ir|a|as|es)|cri(?:a|ar|e)|crea|crear)\b[^.\n]{0,15}?\b${PR}s?\b`,
  String.raw`\b(?:[Ee]very|[Ee]ach|[Cc]ada) (?:prompt )?${PR}\b`, String.raw`\bPR comment`, String.raw`\bPR #\d`,
  String.raw`\bPRs? (?:is|are) blocked`, String.raw`\bPR-friendly`, String.raw`\b[Ii]n (?:the |a |your |each |every )?${PR}\b`,
  String.raw`\b[Ee]n (?:el |un |cada )?${PR}\b`, String.raw`[A-Za-zÀ-ÿ]\s+nos?\s+(?:${PR}s?|CI)\b`,
  String.raw`\b[Pp]ush(?:es|ing)? and open`, String.raw`\bCI gate`, String.raw`\b[Ii]n (?:the |your |a |our )?CI\b`, String.raw`\b[Oo]n CI\b`,
  String.raw`\b[Ee]n (?:el |la )?CI\b`,
].join("|"));
const steers = (t, pt) => { const u = pt ? t.replace(ptNegation, "") : dropNegations(t); return steersRe.test(u) || (!!pt && ptNoRe.test(u)); };

H.main(() => {
  // the guard's own reader, both ways
  const missed = ["Open a pull request", "push and open one", "on every PR", "a CI gate", "runs in CI", "Then create a pull request with the summary.",
    "Never skip opening a PR.", "Never merge without the CI gate."].filter((s) => !steers(s))
    .concat(["No PR, inclui o resumo.", "Depois, no PR, cola o resumo.", "No CI corre a suite completa."].filter((s) => !steers(s, true)));
  const flagged = ["no PR or CI needed", "no pull requests, no CI", "never open a PR", "without a PR", "locally, not in CI", "Do not create a pull request.",
    "(no CI, no extra service)", "a PRD", "the CIA"].filter((s) => steers(s))
    .concat(["sem pull requests, sem CI", "Nunca abras um PR.", "Tudo local: sem GitHub Actions, sem CI pago, sem pull requests."].filter((s) => steers(s, true)));
  ok(!missed.length && !flagged.length, `the PR / CI reader catches EN / PT / ES steering and lets negations through (missed: ${missed.join(" | ")}; flagged: ${flagged.join(" | ")})`);

  const readme = read("README.md");
  const ptAt = readme.search(/^## Português\b/m);
  const parts = [["README.md (EN)", ptAt === -1 ? readme : readme.slice(0, ptAt), false], ["README.md (PT)", ptAt === -1 ? "" : readme.slice(ptAt), true],
    ["CLAUDE.md", read("CLAUDE.md"), false], ...fs.readdirSync(path.join(H.ROOT, "commands")).map((f) => [`commands/${f}`, read("commands", f), false])];
  eq(parts.filter(([, t, pt]) => steers(t, pt)).map(([p]) => p), [], "no README, command or maintainer text steers toward pull requests or CI (CHANGELOG.md exempt)");
  ok(ptAt !== -1 && readme.length - ptAt > 1500, "the README has a Portuguese part, read as PT");

  // ---- /operate: user-only prose that never starts a run -----------------------------------------------------------------------
  const op = read("commands", "operate.md");
  const front = (/^---\n([\s\S]*?)\n---\n/.exec(op) || [])[1] || "";
  ok(/^disable-model-invocation: true$/m.test(front), "/operate is user-only (disable-model-invocation: true): the model never runs it on its own");
  ok(!/allowed-tools/i.test(front) && !/!`/.test(op), "/operate has no allowed-tools and no ! line (no Bash(node:*) widening for its turn — it is prose)");
  ok(!/\$ARGUMENTS/.test(op) && /reads no arguments/.test(op), "/operate reads no arguments (nothing of the user's line reaches a command)");
  const body = op.slice(op.indexOf("---", 3) + 3);
  ok(body.indexOf("dev-spec run report") !== -1 && body.indexOf("dev-spec run report") < body.indexOf("dev-spec run plan"), "/operate runs dev-spec's own `run report`, then `run plan`");
  ok(/runnable CLI line dev-spec-driven's\s+MCP server names/.test(body) && /bare\s+`dev-spec` only when it is on PATH/.test(body), "…through the runnable CLI line dev-spec-driven's MCP server names (dev-spec on PATH only when it is)");
  ok(/exactly as printed/.test(body), "…and shows both outputs exactly as printed");
  // the model-facing text names no way to start one: a prohibition listing them would point at them. The bullet pinned WHOLE, between
  // its neighbours (any word added fails), and no `claude` command form anywhere in it — a code span naming claude, or claude (any
  // extension) followed by a flag
  ok(flat(body).includes("and stop. - The plan names the line that starts a run. Never start a run in any way: only the user starts one, by typing that line. If they ask you to, say so. - This message ended") &&
    !/`[^`\n]*\bclaude\b[^`\n]*`/i.test(body) && !/\bclaude(?:\.[a-z0-9]+)?\s+-{1,2}[a-z]/i.test(body),
    "/operate never starts a run, in any way — only the user does, by typing the line (the bullet whole) — and holds no `claude` command form");
  ok(/This message ended any autopilot run that was on in this session — any message the user types ends one/.test(body),
    "/operate says its own message ended any run on in the session (any message the user types ends one)");
  ok(/dev-spec-driven\s+1\.47\.0 or later/.test(body), "/operate names the dev-spec-driven it needs (1.47.0 or later) when `run` is missing");
  ok(/Never approve a phase, sign anything off, merge or push/.test(body), "/operate never approves, signs off, merges or pushes");

  // ---- the README's promises ---------------------------------------------------------------------------------------------------
  const en = ptAt === -1 ? readme : readme.slice(0, ptAt);
  const pt = ptAt === -1 ? "" : readme.slice(ptAt);
  // the line to type, at its three sites, each sentence whole — and `run away` named nowhere else
  const count = (t, s) => t.split(s).length - 1;
  ok(flat(en).includes("dev-spec-driven 1.47.0 can run a project's roadmap unattended: you type `/executeTask --autopilot run` — or `/executeTask --autopilot run away` when its approval guard is at ask or deny — and it works through the features whose tasks you approved, one at a time, while you are away.") &&
    flat(en).includes("2. **Type the line yourself** — the one the plan prints: `/executeTask --autopilot run`, or `/executeTask --autopilot run away` (Claude's questions refused: it takes the reversible path and records it) when dev-spec-driven's approval guard is at ask or deny — at off, the guard's default, dev-spec-driven refuses `away`.") &&
    flat(pt).includes("escreves `/executeTask --autopilot run` (`/executeTask --autopilot run away` quando o guarda de aprovações dele está em ask ou deny — em off, o valor por omissão, o `away` é recusado) e ele trata, uma de cada vez, das features cujas tarefas aprovaste.") &&
    count(readme, "--autopilot run away") === 3,
    "README (EN intro, EN Use step 2, PT intro — each whole, and no other site): the line to type is the plan's — `/executeTask --autopilot run`, or `… run away` only with dev-spec's approval guard at ask or deny (refused at off)");
  // how a run ends — dev-spec-driven's rule, with its verify-only exception in dev-spec-driven's own words (EN and PT), each whole:
  // the exception keys on the feature's END (`done`), never on its tasks being verified
  ok(flat(en).includes("The run ends at the end of the queue, after two features in a row with no task ticked (a feature that only re-verifies ticked tasks and ends done does not count), when a feature pauses for you while one of its agents is still running, or at **any** message you type.") &&
    flat(pt).includes("das features cujas tarefas aprovaste. Duas features seguidas sem uma tarefa marcada terminam a execução (uma feature que só volta a verificar tarefas já marcadas e termina como done não conta). O operador"),
    "README (EN Use step 3, PT intro): two features in a row with no task ticked end the run — a feature that only re-verifies ticked tasks and ends done does not count (dev-spec-driven's words: the end, done)");
  // the PowerShell watchdog line is per launch: `$env:` lasts as long as the window, so both variables are set in a try and removed,
  // both, in its finally (which runs after Ctrl+C too) — dev-spec-driven's `run plan` prints the same line
  const PS = "try { $env:CLAUDE_CODE_RETRY_WATCHDOG='1'; $env:CLAUDE_CODE_RETRY_WATCHDOG_MAX_USAGE_LIMIT_WAIT_MS='21600000'; claude } finally { Remove-Item Env:CLAUDE_CODE_RETRY_WATCHDOG, Env:CLAUDE_CODE_RETRY_WATCHDOG_MAX_USAGE_LIMIT_WAIT_MS -ErrorAction SilentlyContinue }";
  ok(count(en, PS) === 1 && count(pt, PS) === 1 && count(readme, "$env:CLAUDE_CODE_RETRY_WATCHDOG='1'") === 2 &&
    en.includes("CLAUDE_CODE_RETRY_WATCHDOG=1 CLAUDE_CODE_RETRY_WATCHDOG_MAX_USAGE_LIMIT_WAIT_MS=21600000 claude"),
    "README (EN + PT): the per-launch watchdog line — PowerShell's sets both variables in a try and removes both in its finally (no bare `$env:` line left); POSIX's per process; a 6 h cap");
  ok(/`finally`, which runs when that `claude` exits — Ctrl\+C included/.test(en) && /remove-as no `finally`, que corre quando esse `claude` termina — também com Ctrl\+C/.test(pt),
    "README (EN + PT): the PowerShell caveat stated in both — `$env:` lasts the window; the finally runs when that claude exits, Ctrl+C included");
  // the 6 h cap's variable is Claude Code 2.1.301's: an older one ignores it (and waits for the reset)
  ok(/6 hours: [^\n]*\n?[^\n]*The cap needs Claude Code\s+2\.1\.301 or later — an older one ignores it/.test(en) && /teto de 6 h \(`21600000` ms\) precisa do Claude Code 2\.1\.301 ou mais recente/.test(pt),
    "README (EN + PT): the watchdog's 6 h cap needs Claude Code 2.1.301 or later (an older one ignores it)");
  ok(!/"env"\s*:/.test(readme), "README: never a settings.json `env` snippet (a user-wide watchdog makes every session wait silently at a limit)");
  ok(en.includes("https://github.com/linofcp007/dev-spec-driven/blob/main/skills/dev-spec-driven/references/subagent-execution.md"), "README: what each checkpoint loses — a link to dev-spec-driven's own text");
  ok(/^## Stated limits$/m.test(en) && /idle_prompt/.test(en) && /VS Code/.test(en) && /Windows Terminal/.test(en) && /unmeasured/i.test(en), "README: the stated limits — the VS Code / terminal notification and OSC 9 cases unmeasured");
  // a prompt a command Claude runs posts into its own session reads as typed (dev-spec states it) — stated with no recipe: the limit
  // pinned WHOLE between its neighbours, EN and PT, so it names no socket, pipe, channel, command or tool (any word added fails)
  ok(flat(en).includes("there is no notification. - **A prompt from Claude's own command.** A prompt that a command Claude runs posts into its own session reads as typed to dev-spec-driven and can start a run (dev-spec-driven states it; the same reach as a grant file written by hand). - **The run's own limits**") &&
    flat(pt).includes("Um terminal fechado termina a execução. Uma mensagem que um comando corrido pelo Claude envie para a própria sessão chega ao dev-spec-driven como escrita por ti e pode iniciar uma execução (o dev-spec-driven declara-o; o mesmo alcance de um ficheiro de concessão escrito à mão). Os limites da própria execução"),
    "README (EN + PT): stated — a prompt a command Claude runs posts into its own session reads as typed and can start a run; no recipe (the limit whole: no socket, pipe or channel named)");
  ok(/^## Uninstall$/m.test(en) && en.includes("/plugin uninstall dev-master-operator@dev-master-operator-marketplace"), "README: how to uninstall");
  ok(en.includes("**Nothing leaves this machine** — no service, no account, no network"),"README: nothing leaves the machine — no service, no account, no network");
  ok(en.includes("dev-spec-driven writes the end notice **before** it removes the grant, rewrites the\n  grant when the run goes on, and removes the session's end notice whenever you type in that session") &&
    /Stop hook/.test(en) && /never delays a turn/.test(en), "README: the end rings from a background Stop hook, and the order it relies on is stated (notice before the grant's removal; a rewrite when the run goes on; a prompt removes the notice)");
  ok(/escrito ANTES\s+de a concessão do piloto automático ser removida/.test(pt) && /hook Stop/.test(pt), "README (PT): the same order, and the Stop hook");
  // a merge / push / sign-off point under `run`: that feature waits, the run goes on (only `all` ends there)
  ok(!/the run stops and waits there/.test(en) && /that feature waits for you there — with `run`, the run goes on with\s+the next feature; with `all`, the autopilot ends there/.test(en),
    "README: at a merge, a push or a sign-off, that feature waits for you — with `run` the run goes on with the next feature, with `all` the autopilot ends");
  // whose language dev-spec's end notice speaks: the project's for a run, the feature's for one feature
  ok(!/in the feature's language/.test(en) && /in the project's language for a run \(the feature's\s+for one feature\)/.test(en) && /na língua do projeto numa execução e na da feature numa só feature/.test(pt),
    "README (EN + PT): the end notice is in the project's language for a run, the feature's for one feature");
  // Claude Code's documented `-p` teardown: it kills an async hook still running
  // — and its consequence: the sentences whole, EN and PT
  ok(flat(en).includes("- **A one-shot `claude -p`** kills any background hook still running at its teardown (Claude Code's documentation): a `-p` session that exits when the run ends may never ring. **A background session** (`claude --bg`):") &&
    flat(pt).includes("e uma sessão em segundo plano (`claude --bg`). Um `claude -p` mata os hooks em segundo plano que ainda correm quando termina (documentação do Claude Code): um `-p` que sai no fim da execução pode nunca tocar. Um terminal fechado termina a execução."),
    "README (EN + PT): a one-shot `claude -p` kills any background hook still running at its teardown (documented) — a -p session that exits when the run ends may never ring");
  // the Notification matcher is every documented wait, quota_auto_resume_stale included, and quota_auto_resume_disabled (the
  // usage-limit wait ending without a resume) — the maintainer notes, the CHANGELOG and the hook's header say so, the clause whole,
  // and each names hooks.json's matcher as it is (its types, in its order, no other)
  const WAITS = "every documented wait: the types Claude Code's hooks documentation names for its waits for the user, `quota_auto_resume_stale` included, and `quota_auto_resume_disabled` — Claude Code's usage-limit wait ending without a resume; with the grant still on, both ring \"waiting\": the run stopped at a usage limit";
  const header = (/\/\*\*([\s\S]*?)\*\//.exec(read("hooks", "notify-hook.js")) || [])[1] || "";
  const matcher = JSON.parse(read("hooks", "hooks.json")).hooks.Notification[0].matcher;
  const spaced = matcher.split("|").join(" | ");
  // each list read between its delimiters (" (10 s)", the backticks, " ("): a type added or left out fails
  eq([["CLAUDE.md", read("CLAUDE.md"), "Notification " + matcher + " (10 s)"], ["CHANGELOG.md", read("CHANGELOG.md"), "`" + spaced + "`"],
    ["hooks/notify-hook.js (header)", header.replace(/\n\s*\*\s?/g, " "), "hook on " + spaced + " ("]]
    .filter(([, t, list]) => !flat(t).includes(WAITS) || !flat(t).includes(list)).map(([f]) => f), [],
    "the Notification matcher is every documented wait, quota_auto_resume_stale included, and quota_auto_resume_disabled — with the grant on both ring \"waiting\" (CLAUDE.md, CHANGELOG, the hook's header: the clause whole, and hooks.json's matcher as it is)");
  // the README's waits for you: the sentence whole, the usage limit's two waits included
  ok(flat(en).includes("- **While a run waits for you.** An autopilot on in the session and Claude Code waiting for you (a permission prompt, an MCP form or a link an MCP server asks you to open, a background session's question, a usage limit that reset while the computer slept — the run stopped at the limit and Claude Code waits for your Enter —, Claude Code giving up its wait for a usage limit to reset, or about a minute of idle in a terminal):"),
    "README: the waits that ring \"waiting\" with the run on — the usage limit that reset while the computer slept, and Claude Code giving up its wait for a usage limit to reset, included (the sentence whole)");
  // the README's numbers are the code's: the Stop's wait (POLL_MS × POLL_MAX) and the cold path's file checks (counted here)
  const NH = require(H.HOOK);
  const capS = (NH.POLL_MS * NH.POLL_MAX) / 1000;
  ok(NH.POLL_MS === 250 && en.includes(`a look every quarter of a second, ${capS} s at most`) && en.includes(`more than ${capS} s after the turn ended`) &&
    pt.includes(`(${capS} s no máximo)`) && pt.includes(`mais de ${capS} s depois`), `README (EN + PT): the Stop's wait as the code has it — a look every 250 ms, ${capS} s at most`);
  const { fs: CF, counts } = H.countingFs();
  NH.decide(H.payload("07-prose-a-session-with-no-autopilot"), { fs: CF, tmpdir: H.tmpDir("cold-"), toast: () => true });
  const words = ["no", "one", "two", "three", "four", "five", "six"];
  ok(Object.keys(counts).join() === "lstatSync" && en.includes(`one Node start and ${words[counts.lstatSync]} file checks in the temp folder`),
    `README: the cost in another session is the counted one — ${words[counts.lstatSync]} file checks (lstat), nothing else`);
});
