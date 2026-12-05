// The package: the manifests, hooks.json's one entry, the owner's hard rules (no bin/, no CI, no dependencies, Node core only).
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
  // ---- hooks.json: one Notification entry, exec form ----------------------------------------------------------------------------
  eq(Object.keys(hooks.hooks), ["Notification"], "hooks.json wires ONE event: Notification");
  const n = hooks.hooks.Notification;
  ok(n.length === 1 && n[0].hooks.length === 1, "…one entry, one hook");
  eq(n[0].matcher.split("|").sort(), ["agent_needs_input", "elicitation_dialog", "idle_prompt", "permission_prompt"], "…on the four types where Claude Code waits for the user (an exact list: letters, _ and | only)");
  ok(/^[A-Za-z0-9_|]+$/.test(n[0].matcher), "…the matcher stays on Claude Code's exact-match path (no regex characters)");
  const h = n[0].hooks[0];
  eq({ type: h.type, command: h.command, args: h.args }, { type: "command", command: "node", args: ["${CLAUDE_PLUGIN_ROOT}/hooks/notify-hook.js"] }, "…exec form: command node, the file in args (no shell)");
  ok(h.timeout === 10 && !("async" in h), "…a 10 s timeout, not async");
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
  eq(files.filter((f) => /^commands\//.test(f)), ["commands/operate.md"], "one command: /operate");
});
