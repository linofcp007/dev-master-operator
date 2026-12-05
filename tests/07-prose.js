// The prose: no text steers toward pull requests or CI; /operate is a user-only prose command that never starts a run; the README's
// promises (the line to type, the per-launch watchdog line, the limits, uninstall).
"use strict";

const fs = require("fs");
const path = require("path");
const H = require("./harness.js");
const { ok, eq } = H;

const read = (...p) => fs.readFileSync(path.join(H.ROOT, ...p), "utf8").replace(/\r\n/g, "\n");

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
  ok(/Never type it, never put it in a prompt, a schedule \(CronCreate, ScheduleWakeup,\s+\/loop\) or a new Claude Code process/.test(body) && /only the user starts a run, by typing it/.test(body),
    "/operate never types, schedules or relaunches the line it shows: only the user starts a run");
  ok(/dev-spec-driven\s+1\.47\.0 or later/.test(body), "/operate names the dev-spec-driven it needs (1.47.0 or later) when `run` is missing");
  ok(/Never approve a phase, sign anything off, merge or push/.test(body), "/operate never approves, signs off, merges or pushes");

  // ---- the README's promises ---------------------------------------------------------------------------------------------------
  const en = ptAt === -1 ? readme : readme.slice(0, ptAt);
  ok(en.includes("/executeTask --autopilot run away"), "README: the line the user types is dev-spec's own `/executeTask --autopilot run away`");
  ok(en.includes("$env:CLAUDE_CODE_RETRY_WATCHDOG='1'; $env:CLAUDE_CODE_RETRY_WATCHDOG_MAX_USAGE_LIMIT_WAIT_MS='21600000'; claude") &&
    en.includes("CLAUDE_CODE_RETRY_WATCHDOG=1 CLAUDE_CODE_RETRY_WATCHDOG_MAX_USAGE_LIMIT_WAIT_MS=21600000 claude"), "README: the per-launch watchdog line (PowerShell and POSIX, a 6 h cap)");
  ok(!/"env"\s*:/.test(readme), "README: never a settings.json `env` snippet (a user-wide watchdog makes every session wait silently at a limit)");
  ok(en.includes("https://github.com/linofcp007/dev-spec-driven/blob/main/skills/dev-spec-driven/references/subagent-execution.md"), "README: what each checkpoint loses — a link to dev-spec-driven's own text");
  ok(/^## Stated limits$/m.test(en) && /idle_prompt/.test(en) && /VS Code/.test(en) && /Windows Terminal/.test(en) && /unmeasured/i.test(en), "README: the stated limits — the VS Code / terminal notification and OSC 9 cases unmeasured");
  ok(/^## Uninstall$/m.test(en) && en.includes("/plugin uninstall dev-master-operator@dev-master-operator-marketplace"), "README: how to uninstall");
  ok(en.includes("**Nothing leaves this machine** — no service, no account, no network"),"README: nothing leaves the machine — no service, no account, no network");
  ok(en.includes("dev-spec-driven writes the end notice **before** it removes the grant, rewrites the\n  grant when the run goes on, and removes the session's end notice whenever you type in that session") &&
    /Stop hook/.test(en) && /never delays a turn/.test(en), "README: the end rings from a background Stop hook, and the order it relies on is stated (notice before the grant's removal; a rewrite when the run goes on; a prompt removes the notice)");
  const pt = ptAt === -1 ? "" : readme.slice(ptAt);
  ok(/escrito ANTES\s+de a concessão do piloto automático ser removida/.test(pt) && /hook Stop/.test(pt), "README (PT): the same order, and the Stop hook");
});
