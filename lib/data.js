"use strict";

/**
 * dev-master-operator — the shared data folder (1.3.0). A local folder other apps read (an "everything in one place" folder: the
 * accounts and limits another tool publishes, the runs and projects this plugin publishes), one JSON file per topic, each in one
 * envelope: { schema: "pdk.<topic>", version, generatedAt (UTC), source, description, data }. Field names English and stable.
 * The folder: DEV_MASTER_OPERATOR_DATA_DIR when set, else ~/.pdk/dados. This plugin WRITES there only when the folder already
 * exists — it never creates it (a user without such a folder gets nothing written) — and reads only what is there.
 * Writes are atomic (a temp file beside it, then a rename): a reader sees the old file or the new one, never half of one.
 * Node core only.
 */

const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const READ_MAX = 512 * 1024; // bytes of a data file read (a larger one is not ours to read)
const RUNS_MAX = 50; // run ends runs.json keeps (the newest)
const TEXT_MAX = 1024; // characters of a run end's text kept (dev-spec's notice is ≤ 1 KB)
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
// A data file → its envelope when it parses and names `schema` with a version this code reads (1), else null. `stale`: older than
// maxAgeMs (by generatedAt) — the caller decides what that means.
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
    return { ...doc, stale: !Number.isFinite(at) || (opts.maxAgeMs !== undefined && now - at > opts.maxAgeMs) };
  } catch {
    return null;
  } finally {
    if (fd !== null) { try { F.closeSync(fd); } catch { /* closed */ } }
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
    F.renameSync(tmp, file);
    return true;
  } catch {
    try { F.unlinkSync(tmp); } catch { /* gone */ }
    return false;
  }
}
// A run's end (dev-spec's end notice, shown by the bell) → runs.json's newest entry, the last RUNS_MAX kept. Only where the data
// folder exists. The session id is kept as a hash (sha256, 16 hex) — never the id itself. → true when written.
function recordRunEnd({ project, sessionId, text }, opts = {}) {
  const F = opts.fs || fs;
  const dir = existingDir(opts.dir !== undefined ? opts.dir : dataDir(opts.env), F);
  if (!dir) return false;
  const prev = readDoc(path.join(dir, "runs.json"), "pdk.runs", { fs: F });
  const old = prev && Array.isArray(prev.data.runs) ? prev.data.runs.filter((r) => r && typeof r === "object") : [];
  const entry = {
    project: typeof project === "string" ? project.slice(0, 1024) : null,
    session: crypto.createHash("sha256").update(String(sessionId)).digest("hex").slice(0, 16),
    endedAt: new Date(opts.now === undefined ? Date.now() : opts.now).toISOString(),
    text: String(text).slice(0, TEXT_MAX),
  };
  return writeDoc(dir, "runs.json", "pdk.runs", "The last 50 autopilot runs that ended (dev-spec-driven's end notice, as the bell showed it), newest last.",
    { runs: [...old, entry].slice(-RUNS_MAX) }, { fs: F, now: opts.now });
}

module.exports = { dataDir, existingDir, readDoc, writeDoc, recordRunEnd, RUNS_MAX, READ_MAX, SOURCE };
