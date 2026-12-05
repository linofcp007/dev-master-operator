// The bell's decision (hooks/notify-hook.js decide), in-process: which file rings, which stays silent, the claim, the cost.
"use strict";

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const H = require("./harness.js");
const { ok, eq, skip } = H;
const { decide, NOTICE_MAX } = require("../hooks/notify-hook.js");
const T = require("../lib/text.js");

const SID = "16df1e86-5bd9-41e3-9103-241b2b1595df";
const OTHER = "0b5c2d4e-1111-4222-8333-944455556666";
const posix = process.platform !== "win32";

// One decide in a fresh folder: files planted by `plant(dir)`, then decide with io → { calls, dir }.
function row(plant, opts = {}) {
  const dir = H.tmpDir("hook-");
  if (plant) plant(dir);
  const rec = H.recorder();
  const io = { tmpdir: dir, toast: rec.toast, locale: "en-US", ...(opts.io || {}) };
  const out = decide(opts.raw !== undefined ? opts.raw : H.payload(opts.sid || SID), io);
  return { calls: rec.calls, dir, out };
}

H.main(() => {
  // ---- what rings -------------------------------------------------------------------------------------------------------------
  {
    const text = "dev-spec autopilot: run ended — checkout done, profile paused (a question). dev-spec run report";
    const r = row((d) => H.writeNotice(d, SID, text));
    eq(r.calls, [[T.TITLE, text]], "an end notice of the payload's session → one toast: title dev-spec, body dev-spec's text as written");
    ok(r.out === null && H.filesLike(r.dir, "dev-spec-").length === 0, "…the hook answers nothing, and the notice is gone — no claim left behind");
  }
  {
    const text = "dev-spec autopilot: execução terminada — checkout feito, perfil em pausa (uma pergunta).";
    const r = row((d) => H.writeNotice(d, SID, "\n  " + text + "  \n"));
    eq(r.calls, [[T.TITLE, text]], "a PT notice (UTF-8, accents) is shown trimmed, in its own words");
  }
  {
    const r = row((d) => H.writeGrant(d, SID, "not dev-spec's format at all"));
    eq(r.calls, [[T.TITLE, T.WAITING.en]], "no notice, the grant file exists → the waiting toast (its content never read: any content)");
    ok(H.exists(path.join(r.dir, H.flagName("autopilot", SID))), "…and the grant file is left as it was (dev-spec's to remove)");
  }
  {
    const r = row((d) => H.writeGrant(d, SID), { io: { locale: "pt-PT" } });
    eq(r.calls, [[T.TITLE, T.WAITING.pt]], "the waiting toast in the machine's language (pt-PT → PT)");
  }
  {
    const r = row((d) => { H.writeNotice(d, SID, "ended: done"); H.writeGrant(d, SID); });
    eq(r.calls, [[T.TITLE, "ended: done"]], "both files → the end notice rings, once (never the waiting toast beside it)");
  }
  // ---- what stays silent ------------------------------------------------------------------------------------------------------
  {
    const r = row(null);
    eq(r.calls, [], "no file of the session → silent");
  }
  {
    const r = row((d) => { H.writeNotice(d, OTHER, "another session's end"); H.writeGrant(d, OTHER); });
    eq(r.calls, [], "another session's notice and grant → silent (keyed by the payload's session)");
    ok(H.exists(path.join(r.dir, H.flagName("autopilot-end", OTHER))), "…and another session's notice is never touched");
  }
  for (const [label, raw, plantSid] of [["no session_id", JSON.stringify({ hook_event_name: "Notification" }), "undefined"],
    ["a blank session_id", JSON.stringify({ session_id: "  " }), "  "], ["an empty session_id", JSON.stringify({ session_id: "" }), ""],
    ["a session_id that is no string", JSON.stringify({ session_id: 42 }), "42"]]) {
    const r = row((d) => { H.writeNotice(d, plantSid, "x"); H.writeGrant(d, plantSid); }, { raw });
    eq(r.calls, [], `${label} → silent (no file is named from it)`);
  }
  for (const [label, raw] of [["a payload that is no JSON", "{not json"], ["a JSON array", JSON.stringify([{ session_id: SID }])], ["JSON null", "null"], ["an empty payload", ""]]) {
    const r = row((d) => { H.writeNotice(d, SID, "x"); H.writeGrant(d, SID); }, { raw });
    eq(r.calls, [], `${label} → silent`);
  }
  {
    const r = row((d) => H.writeNotice(d, " " + SID + " ", "padded"), { sid: " " + SID + " " });
    eq(r.calls, [[T.TITLE, "padded"]], "the session id is hashed as given (dev-spec's sessionFlagFile: String(id), never trimmed)");
  }
  {
    const r = row((d) => { H.writeNotice(d, SID, ""); });
    ok(r.calls.length === 0 && !H.exists(path.join(r.dir, H.flagName("autopilot-end", SID))), "an empty notice → no toast (and it is taken: nothing to show twice)");
  }
  {
    const r = row((d) => { H.writeNotice(d, SID, "   \n "); H.writeGrant(d, SID); });
    eq(r.calls, [[T.TITLE, T.WAITING.en]], "a blank notice with the grant on → the waiting toast");
  }
  // ---- the notice's own rules: size, type, owner ------------------------------------------------------------------------------
  // the bound is dev-spec's contract (the text only, at most 1 KB) — written here as a number, never read back from the module
  eq(NOTICE_MAX, 1024, "the notice's bound is dev-spec's contract: 1024 bytes");
  {
    const r = row((d) => H.writeNotice(d, SID, "x".repeat(1024)));
    eq(r.calls, [[T.TITLE, "x".repeat(1024)]], "a notice of exactly 1024 bytes rings");
  }
  {
    const r = row((d) => H.writeNotice(d, SID, "x".repeat(1025)));
    ok(r.calls.length === 0 && H.exists(path.join(r.dir, H.flagName("autopilot-end", SID))), "a notice of 1025 bytes → silent, and left in place (never claimed: no dev-spec notice is that long)");
  }
  {
    const r = row((d) => fs.mkdirSync(path.join(d, H.flagName("autopilot-end", SID))));
    ok(r.calls.length === 0 && fs.statSync(path.join(r.dir, H.flagName("autopilot-end", SID))).isDirectory() && H.filesLike(r.dir, "dev-spec-").length === 1,
      "a folder at the notice's name → silent, the folder left where it was (never renamed)");
  }
  {
    const r = row((d) => fs.mkdirSync(path.join(d, H.flagName("autopilot", SID))));
    eq(r.calls, [], "a folder at the grant's name → no waiting toast (a grant is a regular file)");
  }
  {
    const r = row((d) => H.writeNotice(d, SID, "someone else's"), { io: { uid: 4242 } });
    ok(r.calls.length === 0 && H.exists(path.join(r.dir, H.flagName("autopilot-end", SID))), "a notice owned by another account (uid ≠ this one's) → silent, left in place");
  }
  {
    const r = row((d) => H.writeGrant(d, SID), { io: { uid: 4242 } });
    eq(r.calls, [], "a grant owned by another account → no waiting toast");
  }
  {
    const r = row((d) => H.writeNotice(d, SID, "mine"), { io: { uid: null } });
    eq(r.calls, [[T.TITLE, "mine"]], "no owner to compare (uid null — Windows) → the notice rings");
  }
  {
    // the stat the hook took is a small regular file, but the file grew before it was opened: judged by the opened file's own fstat
    let notice;
    const r = row((d) => { notice = H.writeNotice(d, SID, "y".repeat(4096)); }, {
      io: { fs: H.countingFs((name, args) => (name === "lstatSync" && args[0] === notice ? { value: H.statLike(fs.lstatSync(notice), { size: 10 }) } : undefined)).fs },
    });
    ok(r.calls.length === 0, "a notice that grew past the bound after its lstat → silent (the opened file's fstat judges what is read)");
  }
  {
    // a file swapped in after the lstat: the lstat told one of this account's, the opened file's own fstat tells another account's
    let notice;
    const r = row((d) => { notice = H.writeNotice(d, SID, "swapped in"); }, {
      io: { uid: 1000, fs: H.countingFs((name, args) => (name === "lstatSync" && args[0] === notice ? { value: H.statLike(fs.lstatSync(notice), { uid: 1000 }) }
        : name === "fstatSync" ? { value: H.statLike(fs.fstatSync(args[0]), { uid: 4242 }) } : undefined)).fs },
    });
    eq(r.calls, [], "a file of another account swapped in after the lstat → silent (the opened file's own fstat judges its owner)");
  }
  {
    // …and one the opened file's fstat calls no regular file (a FIFO's mode), this account's
    const r = row((d) => H.writeNotice(d, SID, "no regular file"), {
      io: { fs: H.countingFs((name, args) => (name === "fstatSync" ? { value: H.statLike(fs.fstatSync(args[0]), { mode: 0o010644 }) } : undefined)).fs },
    });
    eq(r.calls, [], "…and one the opened file's fstat calls no regular file (a FIFO's mode) → silent (the fstat judges its type too)");
  }
  // ---- two notifications at once: one toast -----------------------------------------------------------------------------------
  {
    // B runs INSIDE A's first close — after A read the notice, before A removed it: only a claim taken before the read keeps B out
    const dir = H.tmpDir("race-");
    H.writeNotice(dir, SID, "the run ended");
    const rec = H.recorder();
    let entered = false;
    const { fs: F } = H.countingFs((name) => {
      if (name === "closeSync" && !entered) { entered = true; decide(H.payload(SID), { tmpdir: dir, toast: rec.toast, locale: "en" }); }
    });
    decide(H.payload(SID), { fs: F, tmpdir: dir, toast: rec.toast, locale: "en" });
    ok(entered && rec.calls.length === 1 && H.filesLike(dir, "dev-spec-").length === 0, `a second notification between the first one's read and its removal → one toast (got ${rec.calls.length}), nothing left`);
  }
  {
    // B runs inside A's rename — after A's lstat, before its claim
    const dir = H.tmpDir("race-");
    H.writeNotice(dir, SID, "the run ended");
    const rec = H.recorder();
    let entered = false;
    const { fs: F } = H.countingFs((name) => {
      if (name === "renameSync" && !entered) { entered = true; decide(H.payload(SID), { tmpdir: dir, toast: rec.toast, locale: "en" }); }
    });
    decide(H.payload(SID), { fs: F, tmpdir: dir, toast: rec.toast, locale: "en" });
    ok(entered && rec.calls.length === 1 && H.filesLike(dir, "dev-spec-").length === 0, `a second notification between the first one's lstat and its claim → one toast (got ${rec.calls.length})`);
  }
  {
    // two notices back to back: a second one written and claimed while the first one's claim waits to be opened — each claim a name
    // of this process's own, so one claim never lands on (nor removes) another: both are shown
    const dir = H.tmpDir("race-");
    H.writeNotice(dir, SID, "first");
    const rec = H.recorder();
    let entered = false;
    const { fs: F } = H.countingFs((name) => {
      if (name === "openSync" && !entered) { entered = true; H.writeNotice(dir, SID, "second"); decide(H.payload(SID), { tmpdir: dir, toast: rec.toast, locale: "en" }); }
    });
    decide(H.payload(SID), { fs: F, tmpdir: dir, toast: rec.toast, locale: "en" });
    eq({ entered, shown: rec.calls.map((c) => c[1]).sort(), left: H.filesLike(dir, "dev-spec-") }, { entered: true, shown: ["first", "second"], left: [] },
      "a second notice claimed while the first claim waits to be opened → both shown, nothing left (each claim a name of its own)");
  }
  {
    const dir = H.tmpDir("twice-");
    H.writeNotice(dir, SID, "once");
    const rec = H.recorder();
    decide(H.payload(SID), { tmpdir: dir, toast: rec.toast });
    decide(H.payload(SID), { tmpdir: dir, toast: rec.toast });
    eq(rec.calls.length, 1, "the same notice through two notifications in a row → one toast");
  }
  {
    // every file a notice read opens is closed
    const { fs: F, counts } = H.countingFs();
    const r = row((d) => H.writeNotice(d, SID, "fd"), { io: { fs: F } });
    ok(r.calls.length === 1 && counts.openSync === 1 && counts.closeSync === 1, `one open, one close (open ${counts.openSync}, close ${counts.closeSync})`);
  }
  // ---- the cost in a session that is not operating ----------------------------------------------------------------------------
  {
    const { fs: F, counts } = H.countingFs();
    const r = row(null, { io: { fs: F } });
    eq({ calls: r.calls, counts }, { calls: [], counts: { lstatSync: 2 } }, "no autopilot in the session → exactly two lstats, no other file call, no toast");
  }
  // ---- swaps after the lstat (POSIX: a FIFO, a link) --------------------------------------------------------------------------
  if (!posix) {
    skip("a FIFO swapped in after the lstat never holds the hook", "no FIFOs on Windows");
    skip("a link swapped in after the lstat is never followed", "Windows has no O_NOFOLLOW: the lstat before the claim is the guard — and only this account writes in its temp folder");
  } else {
    const dir = H.tmpDir("fifo-");
    const regular = path.join(dir, "regular");
    fs.writeFileSync(regular, "small");
    const mk = spawnSync("mkfifo", [path.join(dir, H.flagName("autopilot-end", SID))], { encoding: "utf8" });
    if (mk.status !== 0) skip("a FIFO swapped in after the lstat never holds the hook", "mkfifo is not available");
    else {
      const p = spawnSync(process.execPath, [path.join(H.FIXTURES, "fifo-row.js"), dir, SID, regular], { encoding: "utf8", timeout: 15000 });
      ok(!p.error && p.status === 0 && p.stdout === "[]", `a FIFO at the notice's name, the lstat told a regular file → the open never waits, no toast (status ${p.status}${p.error ? ", " + p.error.code : ""}, out ${JSON.stringify(p.stdout)})`);
    }
    const ldir = H.tmpDir("link-");
    const secret = path.join(ldir, "secret.txt");
    fs.writeFileSync(secret, "a file the notice must never show");
    const notice = path.join(ldir, H.flagName("autopilot-end", SID));
    let linked = true;
    try { fs.symlinkSync(secret, notice); } catch { linked = false; }
    if (!linked) skip("a link swapped in after the lstat is never followed", "links cannot be made here");
    else {
      const rec = H.recorder();
      const { fs: F } = H.countingFs((name, args) => (name === "lstatSync" && args[0] === notice ? { value: fs.lstatSync(secret) } : undefined));
      decide(H.payload(SID), { fs: F, tmpdir: ldir, toast: rec.toast });
      eq(rec.calls, [], "a link at the notice's name, the lstat told a regular file → never followed (O_NOFOLLOW), no toast");
    }
  }
});
