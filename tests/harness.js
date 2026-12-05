"use strict";

/**
 * What every test file shares (zero-dependency). A test file is a plain script run by scripts/test-runner.js in its own hermetic
 * process (its temp folder is os.tmpdir()); it calls ok / eq / skip and, last, done() — which prints the file's total line.
 *   ok(cond, label)       one assertion
 *   eq(actual, expected, label)   deep equality through JSON; a FAIL shows both
 *   skip(label, why)      a check that cannot run here (no FIFO on Windows…): neither a pass nor a fail
 *   done()                the total line, `N passed, M failed` — the runner reads it
 * and the fixtures: the session files dev-spec writes, a toast recorder, an fs that counts (and can run a step inside a call), and a
 * spawned hook process.
 */

const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { spawnSync, spawn } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const HOOK = path.join(ROOT, "hooks", "notify-hook.js");
const FIXTURES = path.join(__dirname, "fixtures");

let pass = 0, fail = 0, skipped = 0;
function ok(cond, label) {
  if (cond) pass++; else fail++;
  console.log(`  ${cond ? "ok" : "FAIL"} - ${label}`);
  return !!cond;
}
function eq(actual, expected, label) {
  const a = JSON.stringify(actual), b = JSON.stringify(expected);
  const same = a === b;
  if (same) pass++; else fail++;
  console.log(`  ${same ? "ok" : "FAIL"} - ${label}${same ? "" : `\n      got      ${a}\n      expected ${b}`}`);
  return same;
}
function skip(label, why) {
  skipped++;
  console.log(`  skip - ${label}${why ? ` (${why})` : ""}`);
}
function done() {
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exitCode = fail ? 1 : 0;
}
// An async test body: run it, report a throw as a FAIL, then done().
function main(fn) {
  Promise.resolve().then(fn).catch((e) => ok(false, `the file threw: ${(e && e.stack) || e}`)).then(done);
}

// A fresh folder under the file's temp folder — removed when the file's process exits (a file run by hand leaves none either).
const made = [];
const tmpDir = (prefix) => {
  const d = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "dmo-" + (prefix || "t-"))));
  made.push(d);
  return d;
};
process.on("exit", () => { for (const d of made) { try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); } catch { /* best effort */ } } });
// dev-spec-driven's per-session file name (hooks/hook-utils.js sessionFlagFile), computed here on its own — tests/02-names.js pins it.
const flagName = (kind, sid) => `dev-spec-${kind}-${crypto.createHash("sha1").update(String(sid)).digest("hex").slice(0, 16)}.flag`;
const writeNotice = (dir, sid, text) => { const f = path.join(dir, flagName("autopilot-end", sid)); fs.writeFileSync(f, text); return f; };
const writeGrant = (dir, sid, body) => { const f = path.join(dir, flagName("autopilot", sid)); fs.writeFileSync(f, body == null ? "{}" : body); return f; };
const exists = (f) => { try { fs.lstatSync(f); return true; } catch { return false; } };
// The files of `dir` whose names start with `prefix` (a claim a hook left behind shows here).
const filesLike = (dir, prefix) => fs.readdirSync(dir).filter((n) => n.startsWith(prefix));
const payload = (sid, extra) => JSON.stringify({ session_id: sid, hook_event_name: "Notification", notification_type: "idle_prompt", message: "Claude is waiting for your input", cwd: os.tmpdir(), ...extra });

// A toast stand-in: records (title, body).
function recorder() {
  const calls = [];
  return { calls, toast: (title, body) => { calls.push([title, body]); return true; } };
}

// An fs that counts the calls a decide makes (by function name) and runs `around(name, args)` BEFORE each one (a test that
// interleaves a second decide, or lies in a stat). `around` may return { value } to answer the call itself.
function countingFs(around) {
  const counts = {};
  const proxy = new Proxy(fs, {
    get(target, key) {
      const v = target[key];
      if (typeof v !== "function" || !/Sync$/.test(String(key))) return v;
      return (...args) => {
        counts[key] = (counts[key] || 0) + 1;
        const r = around ? around(String(key), args) : undefined;
        if (r && "value" in r) return r.value;
        return v.apply(target, args);
      };
    },
  });
  return { fs: proxy, counts };
}
// A copy of a real stat with some fields replaced (its methods kept: isFile() reads mode).
function statLike(real, over) {
  return Object.assign(Object.create(Object.getPrototypeOf(real)), real, over);
}

// The hook as Claude Code runs it — `node <hook>` (exec form), the payload on stdin — with this process's temp folder unless env
// says otherwise. opts: { env, preload (a file required first), input, timeout }. → spawnSync's result.
function runHook(input, opts = {}) {
  const args = [...(opts.preload ? ["--require", opts.preload] : []), HOOK];
  return spawnSync(process.execPath, args, { input, env: { ...process.env, ...(opts.env || {}) }, encoding: "utf8", timeout: opts.timeout || 30000, windowsHide: true, cwd: opts.cwd || os.tmpdir() });
}
// The same, started without waiting (a stdin left open). → the ChildProcess.
const startHook = (opts = {}) => spawn(process.execPath, [...(opts.preload ? ["--require", opts.preload] : []), HOOK],
  { env: { ...process.env, ...(opts.env || {}) }, stdio: ["pipe", "pipe", "pipe"], windowsHide: true, cwd: opts.cwd || os.tmpdir() });

// The recorder preload's log (tests/fixtures/record.js): one JSON object per line.
const readLog = (file) => (exists(file) ? fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);

module.exports = { ok, eq, skip, done, main, ROOT, HOOK, FIXTURES, tmpDir, flagName, writeNotice, writeGrant, exists, filesLike, payload, recorder,
  countingFs, statLike, runHook, startHook, readLog };
