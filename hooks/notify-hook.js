#!/usr/bin/env node
"use strict";

/**
 * dev-master-operator — the bell (zero-dependency: Node core only). Wired from hooks/hooks.json twice: as Claude Code's Notification
 * hook on idle_prompt | permission_prompt | elicitation_dialog | elicitation_url_dialog | agent_needs_input | quota_auto_resume_stale
 * | quota_auto_resume_disabled | quota_auto_resume_fired (every documented wait: the types Claude Code's hooks documentation names
 * for its waits for the user, `quota_auto_resume_stale` included, and `quota_auto_resume_disabled` — Claude Code's usage-limit wait
 * ending without a resume; with the grant still on, both ring "waiting": the run stopped at a usage limit — and, 1.3.0,
 * `quota_auto_resume_fired`, Claude Code going on by itself after a usage limit: with the grant on it rings "resumed"), and as an
 * ASYNC Stop hook (a turn ended — the
 * hook runs in the background, never delays the turn). Any other event: silent. It reads two files
 * dev-spec-driven keeps for the payload's session in the OS temp folder — their NAMES only are shared (dev-spec-driven's
 * hooks/hook-utils.js sessionFlagFile: dev-spec-<kind>-<sha1(session id), 16 hex>.flag; tests/02-names.js pins both with a fixed
 * session id, as dev-spec-driven's own tests do). The grant's look comes first, then the notice's (an end between the two is seen);
 * the notice wins:
 *   1. `autopilot-end` — dev-spec's end notice: written when an autopilot (a section, `all`, a `run`) ends in that session; its whole
 *      content is the text to show (≤ 1 KB). A regular file of this account's, no larger than NOTICE_MAX → CLAIMED by a rename to a
 *      name of this process's own (two notifications racing: one rename wins, the other finds no file — one toast), read through the
 *      opened file's own fstat (a swap after the lstat shows there; O_NONBLOCK: a FIFO never holds the hook; O_NOFOLLOW where the
 *      platform has it: a link is never followed), then removed → a toast: title "dev-spec", body dev-spec's text as written (the
 *      project's language for a run, the feature's for one feature).
 *   2. else `autopilot` — the grant: when it EXISTS (a regular file of this account's — its content is dev-spec's and never read),
 *      an autopilot is on in this session.
 *      - Notification: Claude Code waits for the user → the "waiting" toast (lib/text.js, the machine's language).
 *      - Stop: dev-spec's own Stop hook, running at the same time, is deciding whether the autopilot goes on or ends. The contract
 *        relied on: dev-spec writes the end notice BEFORE it removes the grant, and rewrites the grant when the run goes on. So the
 *        hook waits — every POLL_MS, at most POLL_MAX times — for: the notice (→ claimed, its toast); the grant gone (→ one last
 *        look for the notice, then done); the grant rewritten (another ino / mtimeMs / size than at the start: the run goes on →
 *        done, silent). Existence and lstat metadata only — the grant's content is never read. At the cap: done, silent.
 *   3. else nothing.
 * Keyed by the payload's session by construction: another session's files are never named, so a run that ended (or a session that
 * closed mid-run) in one session never rings in another.
 *
 * It never answers: no output on any path (a Notification hook cannot block, an async Stop hook's output is never read, and this one
 * has nothing to say to Claude Code). It is silent on any trouble — a payload that doesn't parse, no session id, a file it can't
 * read, a notifier that fails or is missing, an exception. Cost when no autopilot ran in the session (every other session): one node
 * start per notification and per turn end, one sha1 per name, TWO lstats in the OS temp folder, no other module loaded, no wait
 * (tests/01-hook.js and tests/05-process.js count them).
 */

const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const NOTICE_MAX = 1024; // bytes of dev-spec's end notice — its contract: the text only, at most 1 KB
const SAFETY_NET_MS = 2000; // a stdin that never ends: decide on what came, then exit
// The Stop's wait for the end notice: one look every POLL_MS, at most POLL_MAX looks (12 s — past dev-spec's own Stop hook's 10 s
// timeout, so its outcome is seen). Claude Code does not enforce an async hook's timeout (hooks.json's 30 is inert): this cap, the
// toast's own 8 s and the 2 s safety net are the hook's only bounds.
const POLL_MS = 250;
const POLL_MAX = 48;
// A synchronous sleep (the hook has nothing else to do): Atomics.wait on a private buffer — no CPU, no timer.
const sleepSync = (ms) => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); };

// dev-spec's per-session file: dev-spec-<kind>-<sha1(session id), 16 hex>.flag in `tmp` (the session id hashed as given).
function flagFile(kind, sessionId, tmp) {
  const h = crypto.createHash("sha1").update(String(sessionId)).digest("hex").slice(0, 16);
  return path.join(tmp, "dev-spec-" + kind + "-" + h + ".flag");
}

// The payload's session id — a non-blank string, as dev-spec reads it — or null (a payload that is JSON null holds none).
const sessionOf = (p) => (p && typeof p.session_id === "string" && p.session_id.trim() ? p.session_id : null);
// A file stat that is a regular file of this account's (uid null: a platform with no owner to compare — Windows).
const ownRegular = (st, uid) => st.isFile() && (uid === null || st.uid === uid);

// dev-spec's end notice at `file` → its text (trimmed; "" when blank), or null: no notice, or one that is no regular file of this
// account's, larger than NOTICE_MAX, or taken by another notification first. A notice it claimed is always removed.
function takeNotice(file, F, uid) {
  let st;
  try { st = F.lstatSync(file); } catch { return null; }
  if (!ownRegular(st, uid) || st.size > NOTICE_MAX) return null;
  const claim = file + "." + process.pid + "-" + crypto.randomBytes(6).toString("hex") + ".claim";
  try { F.renameSync(file, claim); } catch { return null; }
  let fd = null;
  try {
    fd = F.openSync(claim, fs.constants.O_RDONLY | (fs.constants.O_NONBLOCK || 0) | (fs.constants.O_NOFOLLOW || 0));
    const fst = F.fstatSync(fd);
    if (!ownRegular(fst, uid) || fst.size > NOTICE_MAX) return null;
    const buf = Buffer.alloc(NOTICE_MAX);
    const n = F.readSync(fd, buf, 0, NOTICE_MAX, 0);
    return buf.toString("utf8", 0, n).trim();
  } catch {
    return null;
  } finally {
    if (fd !== null) { try { F.closeSync(fd); } catch { /* closed */ } }
    try { F.unlinkSync(claim); } catch { /* gone */ }
  }
}

// Is an autopilot on in the session? — its grant file's lstat when it is a regular file of this account's, else null. ONE lstat.
function grantStat(file, F, uid) {
  try { const st = F.lstatSync(file); return ownRegular(st, uid) ? st : null; } catch { return null; }
}
// The same grant file as at the start? (dev-spec rewrites it when the run goes on: another ino, mtimeMs or size)
const sameGrant = (a, b) => a.ino === b.ino && a.mtimeMs === b.mtimeMs && a.size === b.size;

// A Notification or Stop payload (its raw text) → always null: the hook never answers. Its one effect is a toast, through io.toast
// (default: lib/toast.js — loaded only when a toast is due). io (the tests'): { fs, tmpdir, uid, locale, toast, sleep, env, dataDir, dataFs }.
function decide(raw, io = {}) {
  let p;
  try { p = JSON.parse(raw || "{}"); } catch { return null; }
  const sid = sessionOf(p);
  const event = sid ? p.hook_event_name : null;
  if (event !== "Notification" && event !== "Stop") return null;
  const F = io.fs || fs;
  const tmp = io.tmpdir || os.tmpdir();
  const uid = "uid" in io ? io.uid : typeof process.getuid === "function" ? process.getuid() : null;
  const show = (body) => (io.toast || require(path.join(__dirname, "..", "lib", "toast.js")).toast)(require(path.join(__dirname, "..", "lib", "text.js")).TITLE, body);
  // 1.3.0: a run's end shown → also one entry of the shared data folder's runs.json (lib/data.js, loaded only here: where the folder
  // exists — never created —, the project, the session's hash, the time and the text), through the real fs (io.dataFs: a test's) —
  // never the flag files' fs. After the toast; silent on any trouble, like the rest.
  const ring = (notice) => {
    show(notice);
    try { require(path.join(__dirname, "..", "lib", "data.js")).recordRunEnd({ project: p.cwd, sessionId: sid, text: notice }, { fs: io.dataFs, env: io.env, dir: io.dataDir }); } catch { /* a report */ }
  };
  const end = flagFile("autopilot-end", sid, tmp), grant = flagFile("autopilot", sid, tmp);
  // The grant's look BEFORE the notice's: dev-spec writes the notice, then removes the grant — an end landing between the two looks
  // leaves the notice for the second one (the order the poll's last look keeps too). Still two lstats where nothing runs.
  const start = grantStat(grant, F, uid);
  const notice = takeNotice(end, F, uid);
  if (notice) { ring(notice); return null; }
  if (!start) return null;
  // Notification with the grant on: Claude Code waits for the user ("waiting") — or, 1.3.0, it went on by itself after a usage
  // limit (quota_auto_resume_fired: "resumed")
  if (event === "Notification") {
    const T = require(path.join(__dirname, "..", "lib", "text.js"));
    show(p.notification_type === "quota_auto_resume_fired" ? T.resumed(io.locale) : T.waiting(io.locale));
    return null;
  }
  // Stop with the grant on: wait for dev-spec's outcome (the notice, the grant gone, or the grant rewritten), up to the cap
  const sleep = io.sleep || sleepSync;
  for (let i = 0; i < POLL_MAX; i++) {
    sleep(POLL_MS);
    const n = takeNotice(end, F, uid);
    if (n) { ring(n); return null; }
    const now = grantStat(grant, F, uid);
    if (!now) {
      const last = takeNotice(end, F, uid); // written before the grant's removal: it may have come between the two looks
      if (last) ring(last);
      return null;
    }
    if (!sameGrant(now, start)) return null;
  }
  return null;
}

// As a process (hooks/hooks.json): the payload from stdin, decide run once — at stdin's end, or from the safety net (a stdin that
// never ends, a terminal) — then exit 0 with no output, whatever happened (exit ends the process: decide never runs twice); a stdin
// that fails exits 0 at once. stdin / exit: the tests' (default: this process's).
function main(stdin = process.stdin, exit = (code) => process.exit(code)) {
  let input = "";
  const run = () => {
    try { decide(input); } catch { /* silent: a Notification hook never blocks and never speaks */ }
    exit(0);
  };
  stdin.setEncoding("utf8");
  stdin.on("data", (c) => { input += c; });
  stdin.on("end", run);
  stdin.on("error", () => exit(0));
  setTimeout(run, SAFETY_NET_MS).unref();
}

module.exports = { decide, main, flagFile, takeNotice, grantStat, sessionOf, NOTICE_MAX, POLL_MS, POLL_MAX };
if (require.main === module) main();
