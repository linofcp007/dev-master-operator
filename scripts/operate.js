#!/usr/bin/env node
"use strict";

/**
 * dev-master-operator — /operate's data (1.3.0, zero-dependency). Two read-only commands, each printing ONE JSON document the command's
 * prose presents (never a decision of its own: dev-spec-driven's CLI answers for its projects, the shared data folder for the
 * accounts):
 *   node operate.js check --dev-spec <dev-spec.js> [--project <dir>]
 *     "Can I leave it running tonight?" — dev-spec's `run plan --json` (the queue, the estimate, the line, the approval guard, the
 *     retry watchdog as THIS environment has it) and `run report --json` (a run with no end recorded), git (a clean tree), the disk,
 *     and — where the shared data folder holds them — this account's limits and capacity against the estimate, and dev-guardian's
 *     last result on this project (1.4.0). → { items: [{ id, ok: true | false | null (unknown) , … }], … }.
 *   node operate.js all <folder> --dev-spec <dev-spec.js>
 *     Every project under <folder> (itself, its folders and theirs — two levels, bounded): with a .specs/ folder, dev-spec's
 *     `list --json` and `run report --json`; with a handover (.handoff/LATEST.md), its date and its next step. Written to the shared
 *     data folder's projects.json when that folder exists.
 * dev-spec's CLI is run by its absolute path with this Node (no shell), each call bounded; its answers are read as data. It writes
 * nothing but projects.json (all) — never a project file. Node core only.
 */

const fs = require("fs");
const path = require("path");
const cp = require("child_process");
const D = require(path.join(__dirname, "..", "lib", "data.js"));

const CALL_TIMEOUT_MS = 60000; // one dev-spec call
const ALL_CALL_TIMEOUT_MS = 30000; // one dev-spec call of `all` (two per project)
const VISIT_MAX = 3000; // folder entries `all` looks at
const PROJECTS_MAX = 80; // projects `all` reports
const SKIP = new Set(["node_modules", "dist", "build", "target", "vendor", "out", "coverage", "__pycache__"]);
// the accounts' data older than this is stale — for a file that does not say so itself (`staleAfter`): twice the 15 minutes the PDK AI
// Hub's tray icon leaves between two reads with its window closed (every minute only with it open), and a margin
const DATA_MAX_AGE_MS = 35 * 60 * 1000;
const DISK_MIN_BYTES = 2 * 1024 ** 3; // a night run wants this much free space
const NEXT_MAX = 400; // characters of a handover's next step kept

// argv → { cmd, pos, flags }: --name value pairs; the rest positional.
function parse(argv) {
  const out = { cmd: argv[0], pos: [], flags: {} };
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--") && i + 1 < argv.length) { out.flags[a.slice(2)] = argv[++i]; continue; }
    out.pos.push(a);
  }
  return out;
}
// dev-spec's CLI with args (+ --json, --project dir) → its parsed JSON, or { error } (no file, a failed start, a timeout, not JSON).
function devSpec(cli, dir, args, timeout) {
  if (!cli) return { error: "no-dev-spec" };
  try { if (!fs.statSync(cli).isFile()) return { error: "no-dev-spec" }; } catch { return { error: "no-dev-spec" }; }
  const r = cp.spawnSync(process.execPath, [cli, ...args, "--json", "--project", dir], { encoding: "utf8", timeout, windowsHide: true, maxBuffer: 8 * 1024 * 1024 });
  if (r.error) return { error: r.error.code === "ETIMEDOUT" ? "timeout" : "start" };
  try { return JSON.parse(r.stdout); } catch { return { error: "not-json", exit: r.status, out: String(r.stderr || r.stdout || "").slice(0, 300) }; }
}
// git in dir → { repo, branch, changed (paths not clean) } — read-only.
function gitState(dir) {
  const g = (args) => cp.spawnSync("git", ["-C", dir, ...args], { encoding: "utf8", timeout: 20000, windowsHide: true });
  const top = g(["rev-parse", "--show-toplevel"]);
  if (top.error || top.status !== 0) return { repo: false };
  const st = g(["status", "--porcelain"]);
  const br = g(["rev-parse", "--abbrev-ref", "HEAD"]);
  return { repo: true, root: String(top.stdout || "").trim() || null, branch: String(br.stdout || "").trim() || null, changed: st.status === 0 ? String(st.stdout).split("\n").filter((l) => l.trim()).length : null };
}
// Free bytes where dir lives, or null (statfs is Node 18.15+).
function freeBytes(dir) {
  try { const s = fs.statfsSync(dir); return Number(s.bavail) * Number(s.bsize); } catch { return null; }
}
// A config folder as compared: resolved, case-folded on Windows.
const sameDir = (a, b) => {
  if (typeof a !== "string" || typeof b !== "string" || !a || !b) return false;
  const n = (x) => { const r = path.resolve(x); return process.platform === "win32" ? r.toLowerCase() : r; };
  return n(a) === n(b);
};
// This session's account in the shared folder's accounts.json: the one whose configDir is CLAUDE_CONFIG_DIR (or, unset, ~/.claude).
function accountOf(accounts, env) {
  const own = env.CLAUDE_CONFIG_DIR && env.CLAUDE_CONFIG_DIR.trim() ? env.CLAUDE_CONFIG_DIR.trim() : path.join(require("os").homedir(), ".claude");
  return accounts.find((a) => a && sameDir(a.configDir, own)) || null;
}

// dev-guardian's last result on this project, by the shared folder's security.json (1.4.0) → the check's `security` item. Ok only for a
// pass whose code has not changed since (a file past its `staleAfter` can't say that any more); not ok for problems that stop a release;
// anything else — an unfinished check, one without a verdict, none, no file — unknown. `result` says which: "never" (the file names the
// project as one never checked) is not "unknown" (nothing is known of it: no file, or a project it does not name — 1.4.1).
function securityItem(doc, dirs) {
  const at = (folder) => dirs.some((d) => sameDir(folder, d));
  const found = doc && Array.isArray(doc.data.projects) ? doc.data.projects.find((p) => p && at(p.folder)) : null;
  const never = !found && !!doc && Array.isArray(doc.data.neverChecked) && doc.data.neverChecked.some(at);
  if (!found) return { id: "security", ok: null, result: never ? "never" : "unknown" };
  const ok = found.result === "blocked" ? false : found.result === "passed" && found.changedSince === false && !doc.stale ? true : null;
  return { id: "security", ok, result: found.result || "unknown", blocking: Number.isFinite(found.blocking) ? found.blocking : null, checkedAt: found.checkedAt || null, changedSince: typeof found.changedSince === "boolean" ? found.changedSince : null };
}

function check(o, env = process.env) {
  const dir = path.resolve(o.flags.project || process.cwd());
  const cli = o.flags["dev-spec"];
  const plan = devSpec(cli, dir, ["run", "plan"], CALL_TIMEOUT_MS);
  const report = devSpec(cli, dir, ["run", "report"], CALL_TIMEOUT_MS);
  const git = gitState(dir);
  const free = freeBytes(dir);
  const ddir = D.existingDir(D.dataDir(env));
  const acc = ddir ? D.readDoc(path.join(ddir, "accounts.json"), "pdk.accounts", { maxAgeMs: DATA_MAX_AGE_MS }) : null;
  const cap = ddir ? D.readDoc(path.join(ddir, "capacity.json"), "pdk.capacity", { maxAgeMs: DATA_MAX_AGE_MS }) : null;
  const sec = ddir ? D.readDoc(path.join(ddir, "security.json"), "pdk.security") : null;
  const accounts = acc && Array.isArray(acc.data.accounts) ? acc.data.accounts : [];
  const me = accountOf(accounts, env);
  const myCap = me && cap && Array.isArray(cap.data.accounts) ? cap.data.accounts.find((c) => c && c.id === me.id) || null : null;
  const planOk = plan && plan.ok === true;
  const estimate = planOk ? plan.estimate || null : null;
  const capMinutes = myCap && Number.isFinite(myCap.hoursLeft) ? Math.round(myCap.hoursLeft * 60) : null;
  const items = [
    { id: "dev-spec", ok: !plan.error, detail: plan.error || null },
    { id: "queue", ok: planOk ? plan.queue.length > 0 : null, count: planOk ? plan.queue.length : null },
    { id: "watchdog", ok: planOk ? plan.watchdog === true : null },
    { id: "approval-guard", ok: planOk ? plan.approvalGuard !== "off" : null, level: planOk ? plan.approvalGuard : null },
    { id: "git", ok: git.repo ? git.changed === 0 : null, changed: git.changed === undefined ? null : git.changed },
    { id: "run-open", ok: report && report.ok === true ? !(report.found === true && report.end === null) : null, at: report && report.found ? report.at : null },
    { id: "disk", ok: free === null ? null : free >= DISK_MIN_BYTES, freeGB: free === null ? null : Math.round(free / 1024 ** 3 * 10) / 10 },
    { id: "capacity", ok: estimate && capMinutes !== null && !(cap && cap.stale) ? capMinutes >= estimate.minutes : null, needMinutes: estimate ? estimate.minutes : null, haveMinutes: capMinutes },
    securityItem(sec, [dir, git.root]),
  ];
  return {
    ok: true, check: "night", project: dir, items,
    plan: planOk ? { queue: plan.queue.map((q) => q.feature), estimate, line: plan.line, approvalGuard: plan.approvalGuard, watchdog: plan.watchdog, launch: plan.launch } : { error: plan.error || plan.code || "failed" },
    data: { dir: ddir, accounts: !!acc, capacity: !!cap, security: !!sec, stale: !!((acc && acc.stale) || (cap && cap.stale)) },
    account: me ? { id: me.id, name: me.name, limits: Array.isArray(me.limits) ? me.limits : [], capacity: myCap } : null,
    recommended: acc && acc.data.recommended ? acc.data.recommended : null,
  };
}

// The projects under root (root itself, its folders and theirs), bounded → [{ dir, specs, handoff }].
function findProjects(root) {
  const found = [];
  let visits = 0;
  const look = (dir) => {
    const has = (rel, kind) => { try { const st = fs.lstatSync(path.join(dir, rel)); return kind === "dir" ? st.isDirectory() : st.isFile(); } catch { return false; } };
    const specs = has(".specs", "dir"), handoff = has(path.join(".handoff", "LATEST.md"), "file");
    if (specs || handoff) found.push({ dir, specs, handoff });
  };
  const walk = (dir, depth) => {
    if (found.length >= PROJECTS_MAX || visits >= VISIT_MAX) return;
    look(dir);
    if (depth >= 2) return;
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries.sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (++visits > VISIT_MAX || found.length >= PROJECTS_MAX) return;
      if (!e.isDirectory() || e.name.startsWith(".") || SKIP.has(e.name)) continue;
      walk(path.join(dir, e.name), depth + 1);
    }
  };
  walk(root, 0);
  return { found, truncated: found.length >= PROJECTS_MAX || visits >= VISIT_MAX };
}
// .handoff/LATEST.md → { title, next } (the "## Next step" section's text, cut), or null.
function handoffOf(dir) {
  try {
    const text = fs.readFileSync(path.join(dir, ".handoff", "LATEST.md"), "utf8").slice(0, 200000);
    const title = (/^# (.+)$/m.exec(text) || [])[1] || null;
    const m = /^## Next step\s*$([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(text);
    const next = m ? m[1].replace(/\s+/g, " ").trim().slice(0, NEXT_MAX) : null;
    return { title: title && title.slice(0, 200), next };
  } catch { return null; }
}

function all(o, env = process.env) {
  const root = path.resolve(o.pos[0] || process.cwd());
  const cli = o.flags["dev-spec"];
  const { found, truncated } = findProjects(root);
  const projects = found.map(({ dir, specs, handoff }) => {
    const p = { folder: dir, name: path.basename(dir), specs, features: null, lastRun: null, handoff: handoff ? handoffOf(dir) : null };
    if (specs) {
      const list = devSpec(cli, dir, ["list"], ALL_CALL_TIMEOUT_MS);
      if (list && Array.isArray(list.features)) p.features = list.features.map((f) => ({ name: f.name, kind: f.kind, phase: f.phase, tasks: f.tasks, tasksDone: f.tasksDone }));
      else p.error = list.error || "list";
      const rep = devSpec(cli, dir, ["run", "report"], ALL_CALL_TIMEOUT_MS);
      if (rep && rep.ok === true && rep.found) p.lastRun = { at: rep.at, end: rep.end, away: rep.away, features: (rep.features || []).map((f) => ({ feature: f.feature, end: f.end, ticked: Array.isArray(f.ticked) ? f.ticked.length : 0, next: f.next })) };
    }
    return p;
  });
  const ddir = D.existingDir(D.dataDir(env));
  const written = ddir ? D.writeDoc(ddir, "projects.json", "pdk.projects", "The projects /operate all found under a folder: each one's dev-spec features and last autopilot run, or its handover's next step.",
    { root, projects }) : false;
  return { ok: true, root, truncated, projects, written: written ? path.join(ddir, "projects.json") : null };
}

function main(argv = process.argv.slice(2), env = process.env) {
  const o = parse(argv);
  let out;
  try {
    if (o.cmd === "check") out = check(o, env);
    else if (o.cmd === "all") out = all(o, env);
    else out = { ok: false, error: "usage: operate.js check --dev-spec <dev-spec.js> [--project <dir>] | all <folder> --dev-spec <dev-spec.js>" };
  } catch (e) {
    out = { ok: false, error: String(e && e.message).slice(0, 300) };
  }
  process.stdout.write(JSON.stringify(out, null, 2) + "\n");
  return out;
}

module.exports = { parse, check, all, findProjects, handoffOf, accountOf, securityItem, main };
if (require.main === module) main();
