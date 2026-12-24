// The package: the manifests, hooks.json's two entries, the owner's hard rules (no bin/, no CI, no dependencies, Node core only).
"use strict";

const fs = require("fs");
const path = require("path");
const { builtinModules } = require("module");
const H = require("./harness.js");
const { ok, eq } = H;

const R = (...p) => path.join(H.ROOT, ...p);
const json = (...p) => JSON.parse(fs.readFileSync(R(...p), "utf8"));
// Every file of the repository but .git and node_modules (relative, forward slashes).
const walk = (dir, rel = "") => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
  if (d.name === ".git" || d.name === "node_modules") return [];
  const r = rel ? rel + "/" + d.name : d.name;
  return d.isDirectory() ? walk(path.join(dir, d.name), r) : [r];
});

H.main(() => {
  const files = walk(H.ROOT);
  const plugin = json(".claude-plugin", "plugin.json");
  const market = json(".claude-plugin", "marketplace.json");
  const pkg = json("package.json");
  const hooks = json("hooks", "hooks.json");

  // ---- the plugin manifest ------------------------------------------------------------------------------------------------------
  eq(plugin.name, "dev-master-operator", "plugin.json names dev-master-operator");
  ok(!("hooks" in plugin), "plugin.json has NO hooks key — Claude Code loads hooks/hooks.json itself; naming it loads it twice ('Duplicate hooks file')");
  ok(!("mcpServers" in plugin) && !("agents" in plugin) && !("skills" in plugin), "plugin.json declares no MCP server, no agent, no skill (the operator has no engine and adds no agent)");
  eq(plugin.commands, "./commands/", "plugin.json's commands are commands/");
  eq(plugin.network, { hosts: [] }, "plugin.json declares that it reaches no network host");
  ok(plugin.license === "MIT" && /^MIT License\n\nCopyright \(c\) 2026 Carlos Pereira\n/.test(fs.readFileSync(R("LICENSE"), "utf8").replace(/\r\n/g, "\n")), "MIT, the holder line as dev-spec-driven's");
  ok(/dev-spec-driven 1\.47\.0 or later/.test(plugin.description), "plugin.json's description says which dev-spec-driven it needs");
  // ---- the marketplace ----------------------------------------------------------------------------------------------------------
  ok(market.name === "dev-master-operator-marketplace" && market.owner && market.owner.name === "linofcp007", "its own marketplace: dev-master-operator-marketplace, owner linofcp007");
  ok(Array.isArray(market.plugins) && market.plugins.length === 1 && market.plugins[0].name === plugin.name && market.plugins[0].source === "./", "the marketplace lists this one plugin, from ./");
  // ---- one version everywhere ---------------------------------------------------------------------------------------------------
  const top = (fs.readFileSync(R("CHANGELOG.md"), "utf8").match(/^## \[?(\d+\.\d+\.\d+)\]?/m) || [])[1];
  eq([plugin.version, market.plugins[0].version, pkg.version, top], Array(4).fill(pkg.version), `one version: plugin.json, the marketplace entry, package.json and CHANGELOG.md's first entry (${pkg.version})`);
  // ---- hooks.json: exactly two entries, both exec form on notify-hook.js ----------------------------------------------------------
  eq(Object.keys(hooks.hooks), ["Notification", "Stop"], "hooks.json wires exactly two events: Notification and Stop");
  const n = hooks.hooks.Notification;
  ok(n.length === 1 && n[0].hooks.length === 1, "Notification: one entry, one hook");
  eq(n[0].matcher.split("|").sort(), ["agent_needs_input", "elicitation_dialog", "elicitation_url_dialog", "idle_prompt", "permission_prompt", "quota_auto_resume_disabled", "quota_auto_resume_fired", "quota_auto_resume_stale"],
    "…on eight types (1.3.0: + quota_auto_resume_fired, Claude Code going on after a usage limit — it rings \"resumed\"), every documented wait — a permission prompt, idle, an MCP form, an MCP URL to open, a background session's input, a usage limit that reset while the computer slept (Claude Code waits for Enter) — and Claude Code's usage-limit wait ending without a resume (quota_auto_resume_disabled); with the grant still on, both usage-limit types ring \"waiting\"; quota_auto_resume_fired stays out (the task continues by itself); an exact list: letters, _ and | only");
  ok(/^[A-Za-z0-9_|]+$/.test(n[0].matcher), "…the matcher stays on Claude Code's exact-match path (no regex characters)");
  const EXEC = { type: "command", command: "node", args: ["${CLAUDE_PLUGIN_ROOT}/hooks/notify-hook.js"] };
  eq(n[0].hooks[0], { ...EXEC, timeout: 10 }, "…exec form (command node, the file in args — no shell), a 10 s timeout, not async — nothing else");
  const s = hooks.hooks.Stop;
  eq(s, [{ hooks: [{ ...EXEC, async: true, timeout: 30 }] }],
    "Stop: one entry, no matcher, exec form on the same file, ASYNC (it never delays a turn), a 30 s timeout Claude Code does not enforce on an async hook — nothing else");
  // the Stop's wait (a liveness bound): past dev-spec's own Stop hook's 10 s timeout, so dev-spec's outcome is seen. Claude Code does
  // not enforce an async hook's timeout: this cap (with the notifier's 8 s and the 2 s safety net) is the hook's own bound.
  const NH = require(H.HOOK);
  const capMs = NH.POLL_MS * NH.POLL_MAX;
  ok(capMs > 10000, `the Stop's wait (${NH.POLL_MAX} looks × ${NH.POLL_MS} ms = ${capMs} ms) outlasts dev-spec's 10 s Stop hook — the hook's own bound (Claude Code does not enforce an async hook's timeout)`);
  // ---- the owner's hard rules --------------------------------------------------------------------------------------------------
  ok(!files.some((f) => /^bin\//.test(f)), "no top-level bin/ (Claude Desktop's marketplace validator refuses a plugin that ships one)");
  ok(!files.some((f) => /^\.github\/(?:workflows\/|dependabot\.ya?ml$)|(?:^|\/)renovate\.json5?$|(?:^|\/)\.renovaterc/.test(f)), "no GitHub Actions workflow, no Dependabot, no Renovate");
  ok(!pkg.dependencies || Object.keys(pkg.dependencies).length === 0, "package.json: no dependency");
  ok(!("devDependencies" in pkg) && !("bin" in pkg) && !("optionalDependencies" in pkg) && !("peerDependencies" in pkg), "package.json: no dev / optional / peer dependency, no bin");
  const sources = files.filter((f) => f.endsWith(".js"));
  const outside = [];
  for (const f of sources) {
    const text = fs.readFileSync(R(f), "utf8");
    for (const m of text.matchAll(/\brequire\(\s*(["'`])([^"'`]+)\1\s*\)/g)) {
      const name = m[2].replace(/^node:/, "");
      if (!name.startsWith(".") && !builtinModules.includes(name)) outside.push(`${f}: ${m[2]}`);
    }
  }
  eq(outside, [], `every require() is Node core or a file of this repository (${sources.length} sources read)`);
  const textFiles = files.filter((f) => /\.(?:js|json|md)$/.test(f));
  eq(textFiles.filter((f) => fs.readFileSync(R(f), "utf8").includes(String.fromCharCode(0xfeff))), [], "no literal U+FEFF in any source, manifest or text");
  const [OPEN, CLOSE] = ["<" + "!--", "--" + ">"]; // built: this file holds neither
  eq(sources.filter((f) => { const t = fs.readFileSync(R(f), "utf8"); return t.includes(OPEN) || t.includes(CLOSE); }), [],
    "no HTML comment opener or closer in any .js (Semgrep's JavaScript parser reads one in a regex literal as a comment and stops there)");
  eq(files.filter((f) => /^\.claude-plugin\//.test(f)).sort(), [".claude-plugin/marketplace.json", ".claude-plugin/plugin.json"], ".claude-plugin/ holds the two manifests only");
  eq(files.filter((f) => /^commands\//.test(f)).sort(), ["commands/handoff.md", "commands/learn.md", "commands/operate.md", "commands/takeover.md"],
    "four commands: /handoff, /learn, /operate, /takeover");
  ok(/\/handoff\b/.test(plugin.description) && /\/takeover\b/.test(plugin.description) && /\.handoff\/LATEST\.md/.test(plugin.description) &&
    /\/handoff\b/.test(market.plugins[0].description) && /\/takeover\b/.test(market.plugins[0].description) && /\/handoff\b/.test(pkg.description),
    "plugin.json, the marketplace entry and package.json describe the handover (/handoff, /takeover; plugin.json names .handoff/LATEST.md)");
  ok([plugin.description, market.plugins[0].description, pkg.description].every((d) => /\/learn\b/.test(d) && /you accept/.test(d)), "…and /learn, whose rules the user accepts (1.5.0)");
});
