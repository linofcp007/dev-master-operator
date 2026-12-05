#!/usr/bin/env node
"use strict";

/**
 * dev-master-operator — the bell (zero-dependency: Node core only). Wired from hooks/hooks.json as Claude Code's Notification hook on
 * idle_prompt | permission_prompt | elicitation_dialog | agent_needs_input: Claude Code waits for the user. It reads two files
 * dev-spec-driven keeps for the payload's session in the OS temp folder — their NAMES only are shared (dev-spec-driven's
 * hooks/hook-utils.js sessionFlagFile: dev-spec-<kind>-<sha1(session id), 16 hex>.flag; tests/02-names.js pins both with a fixed
 * session id, as dev-spec-driven's own tests do):
 *   1. `autopilot-end` — dev-spec's end notice: written when an autopilot (a section, `all`, a `run`) ends in that session; its whole
 *      content is the text to show (≤ 1 KB). A regular file of this account's, no larger than NOTICE_MAX → CLAIMED by a rename to a
 *      name of this process's own (two notifications racing: one rename wins, the other finds no file — one toast), read through the
 *      opened file's own fstat (a swap after the lstat shows there; O_NONBLOCK: a FIFO never holds the hook; O_NOFOLLOW where the
 *      platform has it: a link is never followed), then removed → a toast: title "dev-spec", body dev-spec's text as written (the
 *      feature's language).
 *   2. else `autopilot` — the grant: when it EXISTS (a regular file of this account's — its content is dev-spec's and never read),
 *      an autopilot is on in this session and Claude Code waits for the user → the "waiting" toast (lib/text.js, the machine's
 *      language).
 *   3. else nothing.
 * Keyed by the payload's session by construction: another session's files are never named, so a run that ended (or a session that
 * closed mid-run) in one session never rings in another.
 *
 * It never answers: no output on any path (a Notification hook cannot block, and this one has nothing to say to Claude Code). It is
 * silent on any trouble — a payload that doesn't parse, no session id, a file it can't read, a notifier that fails or is missing, an
 * exception. Cost when no autopilot ran in the session (every other session of a user-wide plugin): one node start, one sha1 per
 * name, TWO lstats in the OS temp folder, no other module loaded (tests/05-process.js counts them).
 */

const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const NOTICE_MAX = 1024; // bytes of dev-spec's end notice — its contract: the text only, at most 1 KB
const SAFETY_NET_MS = 2000; // a stdin that never ends: decide on what came, then exit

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

// Is an autopilot on in the session? — its grant file exists as a regular file of this account's. ONE lstat.
function grantOn(file, F, uid) {
  try { return ownRegular(F.lstatSync(file), uid); } catch { return false; }
}

// A Notification payload (its raw text) → always null: the hook never answers. Its one effect is a toast, through io.toast (default:
// lib/toast.js — loaded only when a toast is due). io (the tests'): { fs, tmpdir, uid, locale, toast }.
function decide(raw, io = {}) {
  let p;
  try { p = JSON.parse(raw || "{}"); } catch { return null; }
  const sid = sessionOf(p);
  if (!sid) return null;
  const F = io.fs || fs;
  const tmp = io.tmpdir || os.tmpdir();
  const uid = "uid" in io ? io.uid : typeof process.getuid === "function" ? process.getuid() : null;
  const show = (body) => (io.toast || require(path.join(__dirname, "..", "lib", "toast.js")).toast)(require(path.join(__dirname, "..", "lib", "text.js")).TITLE, body);
  const notice = takeNotice(flagFile("autopilot-end", sid, tmp), F, uid);
  if (notice) { show(notice); return null; }
  if (grantOn(flagFile("autopilot", sid, tmp), F, uid)) show(require(path.join(__dirname, "..", "lib", "text.js")).waiting(io.locale));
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

module.exports = { decide, main, flagFile, takeNotice, grantOn, sessionOf, NOTICE_MAX };
if (require.main === module) main();
