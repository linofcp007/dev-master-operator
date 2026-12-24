"use strict";

/**
 * dev-master-operator — the shared data folder (1.3.0). A local folder other apps read (an "everything in one place" folder: the
 * accounts and limits another tool publishes, the runs and projects this plugin publishes), one JSON file per topic, each in one
 * envelope: { schema: "pdk.<topic>", version, generatedAt (UTC), source, description, data }. Field names English and stable.
 * The folder: DEV_MASTER_OPERATOR_DATA_DIR when set, else ~/.pdk/dados. This plugin WRITES there only when the folder already
 * exists — it never creates it (a user without such a folder gets nothing written) — and reads only what is there.
 * Writes are atomic (a temp file beside it, then a rename): a reader sees the old file or the new one, never half of one.
 * 1.3.1: a file may say how long it is good for (`staleAfter`, UTC); runs.json — read, added to, written back — under a short lock.
 * Node core only.
 */

const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const READ_MAX = 512 * 1024; // bytes of a data file read (a larger one is not ours to read)
const RUNS_MAX = 50; // run ends runs.json keeps (the newest)
const TEXT_MAX = 1024; // characters of a run end's text kept (dev-spec's notice is ≤ 1 KB)
const STALE_AFTER_MAX_MS = 24 * 60 * 60 * 1000; // a `staleAfter` further from generatedAt than this is not believed
const FUTURE_MS = 5 * 60 * 1000; // a generatedAt further ahead of this clock than this is no date to go by: stale
const LOCK_WAIT_MS = 2000; // how long a record waits for another one's lock — then it writes all the same (a report, never blocked)
const LOCK_OLD_MS = 10000; // a lock older than this was left by a process that died: removed
const STEP_MS = 25; // between two looks at the lock
const RENAME_TRIES = 8; // a rename over a file another program holds open (Windows) is tried again, 25 ms, 50 ms… apart
const BUSY = new Set(["EPERM", "EACCES", "EBUSY"]); // what Windows answers for a file open elsewhere, or on its way out
const sleepSync = (ms) => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); };
let VERSION = "";
try { VERSION = require(path.join(__dirname, "..", "package.json")).version || ""; } catch { VERSION = ""; }
const SOURCE = "dev-master-operator " + VERSION;
const BOM = new RegExp("^" + String.fromCharCode(0xfeff)); // a leading byte-order mark (built: never a literal U+FEFF in source)

// The folder (env first), or null when env names none and there is no home.
function dataDir(env = process.env) {
  const v = env.DEV_MASTER_OPERATOR_DATA_DIR;
  if (typeof v === "string" && v.trim()) return path.resolve(v.trim());
  const home = os.homedir();
  return home ? path.join(home, ".pdk", "dados") : null;
}
// The folder when it exists as a real directory (never a link: lstat), else null.
function existingDir(dir, F = fs) {
  if (!dir) return null;
  try { return F.lstatSync(dir).isDirectory() ? dir : null; } catch { return null; }
}
// A data file → its envelope when it parses and names `schema` with a version this code reads (1), else null. `stale`: past the
// file's own `staleAfter` (1.3.1: the publisher knows how often it writes), or without a usable one older than maxAgeMs (by
// generatedAt); one dated in the future is stale too (1.3.2: written while the clock was wrong, it read as fresh until that day
// came) — the caller decides what that means.
function readDoc(file, schema, opts = {}) {
  const F = opts.fs || fs;
  let fd = null;
  try {
    const st = F.lstatSync(file);
    if (!st.isFile() || st.size > READ_MAX) return null;
    fd = F.openSync(file, "r");
    const buf = Buffer.alloc(st.size);
    const n = F.readSync(fd, buf, 0, st.size, 0);
    const doc = JSON.parse(buf.toString("utf8", 0, n).replace(BOM, ""));
    if (!doc || typeof doc !== "object" || doc.schema !== schema || doc.version !== 1 || !doc.data || typeof doc.data !== "object") return null;
    const at = Date.parse(doc.generatedAt);
    const now = opts.now === undefined ? Date.now() : opts.now;
    const until = Date.parse(doc.staleAfter);
    const own = until > at && until - at <= STALE_AFTER_MAX_MS; // false for a missing or unreadable one (NaN)
    return { ...doc, stale: !Number.isFinite(at) || at - now > FUTURE_MS || (own ? now > until : opts.maxAgeMs !== undefined && now - at > opts.maxAgeMs) };
  } catch {
    return null;
  } finally {
    if (fd !== null) { try { F.closeSync(fd); } catch { /* closed */ } }
  }
}
// tmp takes file's place; a file another program holds open (Windows) is tried again. It throws when it can't.
function renameOver(tmp, file, F = fs, sleep = sleepSync) {
  for (let i = 1; ; i++) {
    try { return void F.renameSync(tmp, file); } catch (e) {
      if (i >= RENAME_TRIES || !BUSY.has(e && e.code)) throw e;
      sleep(STEP_MS * i);
    }
  }
}
// Write `name` in `dir` (which must exist) as one envelope, atomically. A file there of ANOTHER schema is someone else's: left as it
// is (→ false). → true when written.
function writeDoc(dir, name, schema, description, data, opts = {}) {
  const F = opts.fs || fs;
  const file = path.join(dir, name);
  try {
    const st = F.lstatSync(file);
    if (!st.isFile() || st.size > READ_MAX) return false; // a link, a folder, a file past the bound: not ours to replace
    let other = false;
    try { const d = JSON.parse(F.readFileSync(file, "utf8").replace(BOM, "")); other = !d || d.schema !== schema; } catch { other = true; }
    if (other) return false;
  } catch { /* none yet */ }
  const doc = { schema, version: 1, generatedAt: new Date(opts.now === undefined ? Date.now() : opts.now).toISOString(), source: SOURCE, description, data };
  const tmp = file + "." + process.pid + "-" + crypto.randomBytes(6).toString("hex") + ".tmp";
  try {
    F.writeFileSync(tmp, JSON.stringify(doc, null, 2) + "\n", { flag: "wx" });
    renameOver(tmp, file, F, opts.sleep);
    return true;
  } catch {
    try { F.unlinkSync(tmp); } catch { /* gone */ }
    return false;
  }
}
// Run fn while `<name>.lock` in dir is this process's (a `wx` file holding a token): two sessions ending in the same instant each read
// the list the other left. A lock left behind (older than LOCK_OLD_MS) is removed; a wait past LOCK_WAIT_MS runs fn without it.
function withLock(dir, name, fn, opts = {}) {
  const F = opts.fs || fs;
  const sleep = opts.sleep || sleepSync;
  const lock = path.join(dir, name + ".lock");
  const token = process.pid + "-" + crypto.randomBytes(8).toString("hex");
  let held = false;
  for (let waited = 0; !held && waited <= LOCK_WAIT_MS; waited += STEP_MS) {
    try { F.writeFileSync(lock, token, { flag: "wx" }); held = true; } catch (e) {
      if (!e || (e.code !== "EEXIST" && !BUSY.has(e.code))) break; // no such folder, a full disk: fn finds out by itself
      try { if (Date.now() - F.lstatSync(lock).mtimeMs > LOCK_OLD_MS) { F.unlinkSync(lock); continue; } } catch { /* just gone */ }
      sleep(STEP_MS);
    }
  }
  try { return fn(); } finally {
    try { if (F.readFileSync(lock, "utf8") === token) F.unlinkSync(lock); } catch { /* none, or gone */ } // only ever our own
  }
}
// A run's end (dev-spec's end notice, shown by the bell) → runs.json's newest entry, the last RUNS_MAX kept. Only where the data
// folder exists. The session id is kept as a hash (sha256, 16 hex) — never the id itself. → true when written.
function recordRunEnd({ project, sessionId, text }, opts = {}) {
  const F = opts.fs || fs;
  const dir = existingDir(opts.dir !== undefined ? opts.dir : dataDir(opts.env), F);
  if (!dir) return false;
  const entry = {
    project: typeof project === "string" ? project.slice(0, 1024) : null,
    session: crypto.createHash("sha256").update(String(sessionId)).digest("hex").slice(0, 16),
    endedAt: new Date(opts.now === undefined ? Date.now() : opts.now).toISOString(),
    text: String(text).slice(0, TEXT_MAX),
  };
  return withLock(dir, "runs.json", () => {
    const prev = readDoc(path.join(dir, "runs.json"), "pdk.runs", { fs: F });
    const old = prev && Array.isArray(prev.data.runs) ? prev.data.runs.filter((r) => r && typeof r === "object") : [];
    return writeDoc(dir, "runs.json", "pdk.runs", "The last 50 autopilot runs that ended (dev-spec-driven's end notice, as the bell showed it), newest last.",
      { runs: [...old, entry].slice(-RUNS_MAX) }, { fs: F, now: opts.now, sleep: opts.sleep });
  }, { fs: F, sleep: opts.sleep });
}

module.exports = { dataDir, existingDir, readDoc, writeDoc, renameOver, recordRunEnd, RUNS_MAX, READ_MAX, LOCK_OLD_MS, SOURCE };
