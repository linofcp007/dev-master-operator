// The hook as a process, as Claude Code starts it (exec form, the payload on stdin): no output, exit 0, the toast it starts, its cost.
"use strict";

const fs = require("fs");
const path = require("path");
const { EventEmitter } = require("events");
const H = require("./harness.js");
const { ok, eq } = H;

const SID = "16df1e86-5bd9-41e3-9103-241b2b1595df";
const RECORD = path.join(H.FIXTURES, "record.js");
const THROW = path.join(H.FIXTURES, "throw.js");

// A temp folder for the hook (its TMP / TEMP / TMPDIR) and a log folder beside it; on POSIX a notify-send on an absolute PATH entry
// (the recorder intercepts its start — it never runs).
function setup() {
  const tmp = H.tmpDir("proc-");
  const logs = H.tmpDir("logs-");
  const env = { TMP: tmp, TEMP: tmp, TMPDIR: tmp, DMO_TEST_LOG: path.join(logs, "log.jsonl"), DMO_TEST_UNDER: tmp };
  if (process.platform !== "win32" && process.platform !== "darwin") {
    const bin = H.tmpDir("bin-");
    fs.writeFileSync(path.join(bin, "notify-send"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
    env.PATH = bin + path.delimiter + (process.env.PATH || "");
  }
  return { tmp, env, log: env.DMO_TEST_LOG };
}
const spawns = (log) => H.readLog(log).filter((e) => e.ev === "spawn");
const exitOf = (log) => H.readLog(log).find((e) => e.ev === "exit") || { modules: [], counts: {} };
const quiet = (r) => !r.error && r.status === 0 && r.stdout === "" && r.stderr === "";

H.main(async () => {
  {
    const s = setup();
    const r = H.runHook("", { env: s.env, preload: RECORD });
    ok(quiet(r), `an empty stdin → exit 0, no output (status ${r.status}, stdout ${JSON.stringify(r.stdout)}, stderr ${JSON.stringify((r.stderr || "").slice(0, 200))})`);
  }
  {
    const s = setup();
    H.writeNotice(s.tmp, SID, "x");
    const r = H.runHook("{\"session_id\": \"" + SID, { env: s.env, preload: RECORD });
    ok(quiet(r) && spawns(s.log).length === 0 && H.exists(path.join(s.tmp, H.flagName("autopilot-end", SID))), "a payload cut short (no JSON) → exit 0, no output, no toast, the notice untouched");
  }
  {
    const s = setup();
    const text = "dev-spec autopilot: the run ended — 2 done, 1 waiting for you. dev-spec run report";
    H.writeNotice(s.tmp, SID, text);
    const r = H.runHook(H.payload(SID), { env: s.env, preload: RECORD });
    const sp = spawns(s.log);
    ok(quiet(r) && sp.length === 1 && H.filesLike(s.tmp, "dev-spec-").length === 0,
      `the end notice, through the process → ONE notifier started, no output, nothing left (spawns ${sp.length})`);
    const shown = process.platform === "win32" ? [sp[0] && sp[0].title, sp[0] && sp[0].body] : sp[0] ? sp[0].args.slice(-2) : [];
    eq(shown, ["dev-spec", text], "…showing title dev-spec and dev-spec's text");
    ok(sp[0] && path.isAbsolute(sp[0].file) && sp[0].opts.shell === undefined && sp[0].opts.windowsHide === true, "…by the notifier's absolute path, no shell");
  }
  {
    const s = setup();
    H.writeGrant(s.tmp, SID);
    const r = H.runHook(H.payload(SID, { notification_type: "permission_prompt" }), { env: s.env, preload: RECORD });
    ok(quiet(r) && spawns(s.log).length === 1, "the grant on, a permission prompt → the waiting toast, through the process");
  }
  {
    // the cost in every session that is not operating: no toast, two lstats in the temp folder, no lib/ module loaded
    const s = setup();
    const r = H.runHook(H.payload(SID), { env: s.env, preload: RECORD });
    const x = exitOf(s.log);
    const lib = x.modules.filter((m) => m.startsWith(path.join(H.ROOT, "lib")));
    eq({ quiet: quiet(r), spawns: spawns(s.log).length, counts: x.counts, lib }, { quiet: true, spawns: 0, counts: { lstatSync: 2 }, lib: [] },
      "no autopilot in the session → no toast, exactly two lstats in the temp folder, no lib/ module loaded (toast.js and text.js wait for a toast)");
  }
  {
    // an exception inside decide is silence, never a block nor a word
    const s = setup();
    H.writeNotice(s.tmp, SID, "x");
    const r = H.runHook(H.payload(SID), { env: s.env, preload: THROW });
    ok(quiet(r), `decide throws → exit 0, no output (status ${r.status}, stderr ${JSON.stringify((r.stderr || "").slice(0, 200))})`);
  }
  {
    // a stdin that never ends: the safety net decides on what came, then the process exits by itself
    const s = setup();
    H.writeNotice(s.tmp, SID, "held stdin");
    const kid = H.startHook({ env: s.env, preload: RECORD });
    kid.stdin.write(H.payload(SID));
    let out = "";
    kid.stdout.on("data", (d) => { out += d; });
    const t0 = Date.now();
    const killer = setTimeout(() => kid.kill(), 9000);
    const code = await new Promise((resolve) => kid.on("close", (c) => resolve(c)));
    clearTimeout(killer);
    const ms = Date.now() - t0;
    ok(code === 0 && out === "" && ms < 9000 && spawns(s.log).length === 1, `a stdin left open → the hook still rings and exits 0 by itself (${ms} ms, code ${code})`);
    try { kid.stdin.destroy(); } catch { /* closed */ }
  }
  {
    // a stdin that fails (a read error on the pipe): exit 0 at once, nothing thrown — main's stdin and exit, in-process
    const { main } = require("../hooks/notify-hook.js");
    const stdin = new EventEmitter();
    stdin.setEncoding = () => stdin;
    const codes = [];
    let threw = null;
    try { main(stdin, (c) => codes.push(c)); stdin.emit("error", new Error("EIO: the pipe failed")); } catch (e) { threw = e.message; }
    eq({ threw, codes }, { threw: null, codes: [0] }, "a stdin that fails → exit 0 at once, nothing thrown (a Notification hook never fails loud)");
  }
  {
    // hooks/hooks.json's own command lines, ${CLAUDE_PLUGIN_ROOT} as Claude Code fills it
    const hooks = JSON.parse(fs.readFileSync(path.join(H.ROOT, "hooks", "hooks.json"), "utf8"));
    const lines = Object.values(hooks.hooks).flatMap((entries) => entries.flatMap((e) => e.hooks.map((h) => h.args.map((a) => path.resolve(a.split("${CLAUDE_PLUGIN_ROOT}").join(H.ROOT))))));
    eq(lines, [[H.HOOK], [H.HOOK]], "both hooks.json entries start this very file (exec form: node + the file, nothing else)");
  }
  // ---- the async Stop, as Claude Code starts it (exec form, the payload on stdin; Claude Code doesn't wait for it) ---------------
  const STOP = H.payload(SID, { hook_event_name: "Stop", stop_hook_active: false, notification_type: undefined, message: undefined });
  {
    const s = setup();
    const r = H.runHook(STOP, { env: s.env, preload: RECORD });
    const x = exitOf(s.log);
    const lib = x.modules.filter((m) => m.startsWith(path.join(H.ROOT, "lib")));
    eq({ quiet: quiet(r), spawns: spawns(s.log).length, counts: x.counts, lib }, { quiet: true, spawns: 0, counts: { lstatSync: 2 }, lib: [] },
      "Stop, no autopilot in the session → no toast, exactly two lstats in the temp folder, no lib/ module loaded, no wait");
  }
  {
    const s = setup();
    H.writeNotice(s.tmp, SID, "the run ended at the turn's end");
    const r = H.runHook(STOP, { env: s.env, preload: RECORD });
    const sp = spawns(s.log);
    ok(quiet(r) && sp.length === 1 && H.filesLike(s.tmp, "dev-spec-").length === 0, `Stop, the notice there → ONE notifier started, no output, nothing left (spawns ${sp.length})`);
  }
  // dev-spec acting while the hook waits: the parent writes / removes the files on its own timers; the child must exit by itself
  const waitStop = async (s, acts) => {
    const kid = H.startHook({ env: s.env, preload: RECORD });
    let out = "";
    kid.stdout.on("data", (d) => { out += d; });
    kid.stderr.on("data", (d) => { out += d; });
    const timers = acts.map(([ms, act]) => setTimeout(act, ms));
    const killer = setTimeout(() => kid.kill(), 25000); // the liveness bound: the hook's own cap is 12 s
    kid.stdin.end(STOP);
    const code = await new Promise((resolve) => kid.on("close", (c) => resolve(c)));
    clearTimeout(killer);
    timers.forEach(clearTimeout);
    return { code, out, killed: kid.killed };
  };
  {
    const s = setup();
    const grant = H.writeGrant(s.tmp, SID);
    const r = await waitStop(s, [[1200, () => H.writeNotice(s.tmp, SID, "ended while the Stop waited")], [1500, () => fs.unlinkSync(grant)]]);
    const sp = spawns(s.log);
    const shown = process.platform === "win32" ? [sp[0] && sp[0].body] : sp[0] ? sp[0].args.slice(-1) : [];
    ok(r.code === 0 && !r.killed && r.out === "" && sp.length === 1 && shown[0] === "ended while the Stop waited" && H.filesLike(s.tmp, "dev-spec-autopilot-end-").length === 0,
      `Stop, the grant on, the notice written while it waits → ONE notifier with that text, exit 0 by itself, no notice or claim left (code ${r.code}, spawns ${sp.length})`);
  }
  {
    const s = setup();
    const grant = H.writeGrant(s.tmp, SID);
    const r = await waitStop(s, [[600, () => fs.unlinkSync(grant)]]);
    const x = exitOf(s.log);
    ok(r.code === 0 && !r.killed && r.out === "" && spawns(s.log).length === 0 && (x.counts.lstatSync || 0) < 2 + 48 * 2,
      `Stop, the grant removed with no notice → no toast, exit 0 by itself before the cap (lstats ${x.counts.lstatSync} < ${2 + 48 * 2})`);
  }
});
