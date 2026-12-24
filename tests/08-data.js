// The shared data folder (lib/data.js, 1.3.0): the envelope, the atomic write, what is never written; the bell's run-end record and
// its "resumed" toast; /operate's script (scripts/operate.js: check and all) against a stand-in dev-spec CLI.
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { spawnSync } = require("child_process");
const H = require("./harness.js");
const { ok, eq } = H;
const D = require("../lib/data.js");
const T = require("../lib/text.js");
const { decide } = require("../hooks/notify-hook.js");
const OP = require("../scripts/operate.js");

const SID = "16df1e86-5bd9-41e3-9103-241b2b1595df";
const NOW = Date.parse("2026-12-22T10:00:00.000Z");
const read = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const envelope = (schema, data, at) => JSON.stringify({ schema, version: 1, generatedAt: at || new Date(NOW).toISOString(), source: "test", description: "d", data });
const hash = (s) => crypto.createHash("sha256").update(String(s)).digest("hex").slice(0, 16);
const linkOk = (() => { const d = H.tmpDir("ln-"); try { fs.symlinkSync(d, path.join(d, "l"), "junction"); return true; } catch { return false; } })();

// ---- the folder ----------------------------------------------------------------------------------------------------------------
{
  // the runner's hermetic env names a folder that does not exist: a test never writes the user's ~/.pdk/dados
  ok(typeof process.env.DEV_MASTER_OPERATOR_DATA_DIR === "string" && !H.exists(process.env.DEV_MASTER_OPERATOR_DATA_DIR) &&
    D.dataDir() === path.resolve(process.env.DEV_MASTER_OPERATOR_DATA_DIR), "the runner points the data folder at a folder that does not exist (never ~/.pdk/dados)");
  eq([D.dataDir({ DEV_MASTER_OPERATOR_DATA_DIR: "  /x/y  " }), D.dataDir({})], [path.resolve("/x/y"), path.join(os.homedir(), ".pdk", "dados")],
    "dataDir: DEV_MASTER_OPERATOR_DATA_DIR (trimmed, resolved) first, else ~/.pdk/dados");
  const d = H.tmpDir("dir-");
  fs.writeFileSync(path.join(d, "f"), "x");
  eq([D.existingDir(d), D.existingDir(path.join(d, "f")), D.existingDir(path.join(d, "none")), D.existingDir(null)], [d, null, null, null],
    "existingDir: a real folder → itself; a file, nothing, no name → null");
  if (linkOk) {
    fs.symlinkSync(d, path.join(d, "link"), "junction");
    eq(D.existingDir(path.join(d, "link")), null, "existingDir: a link to a folder → null (never followed)");
  } else H.skip("existingDir refuses a link", "no links here");
}

// ---- reading -------------------------------------------------------------------------------------------------------------------
{
  const d = H.tmpDir("rd-");
  const f = path.join(d, "a.json");
  const rd = (text, opts) => { fs.writeFileSync(f, text); return D.readDoc(f, "pdk.accounts", opts); };
  const good = rd(envelope("pdk.accounts", { accounts: [] }), { now: NOW, maxAgeMs: 60000 });
  ok(good && good.schema === "pdk.accounts" && good.stale === false && Array.isArray(good.data.accounts), "readDoc: an envelope of the schema asked → its content, not stale");
  eq([rd(envelope("pdk.other", {})), rd(JSON.stringify({ schema: "pdk.accounts", version: 2, generatedAt: new Date(NOW).toISOString(), data: {} })),
    rd(JSON.stringify({ schema: "pdk.accounts", version: 1, data: "x" })), rd("{not json"), rd("")], [null, null, null, null, null],
    "readDoc: another schema, another version, data not an object, not JSON, empty → null");
  ok(rd(String.fromCharCode(0xfeff) + envelope("pdk.accounts", {})) !== null, "readDoc: a leading byte-order mark is read past (PowerShell 5 writes one)");
  eq([rd(envelope("pdk.accounts", {}, new Date(NOW - 120000).toISOString()), { now: NOW, maxAgeMs: 60000 }).stale, rd(envelope("pdk.accounts", {}, "yesterday"), { now: NOW }).stale],
    [true, true], "readDoc: older than maxAgeMs → stale; no readable generatedAt → stale");
  // 1.3.2: dated in the future — a clock set back since, or wrong when it was written — is no fresh reading, its own staleAfter or not
  const ahead = (ms, after) => rd(JSON.stringify({ schema: "pdk.accounts", version: 1, generatedAt: new Date(NOW + ms).toISOString(), ...(after ? { staleAfter: new Date(NOW + ms + after).toISOString() } : {}), data: {} }), { now: NOW, maxAgeMs: 60000 }).stale;
  eq([ahead(3600000), ahead(3600000, 1800000), ahead(60000), ahead(60000, 1800000)], [true, true, false, false],
    "readDoc: generatedAt an hour ahead of this clock → stale, with a staleAfter or without; a minute ahead (two clocks) → not");
  // 1.3.1: the file's own staleAfter decides, both ways; one that cannot be right falls back to maxAgeMs
  const until = (after, age) => rd(JSON.stringify({ schema: "pdk.accounts", version: 1, generatedAt: new Date(NOW - age).toISOString(), staleAfter: after, data: {} }), { now: NOW, maxAgeMs: 60000 }).stale;
  const at = (ms) => new Date(NOW + ms).toISOString();
  eq([until(at(1000), 3600000), until(at(-1), 30000), until(at(0), 3600000)], [false, true, false],
    "readDoc: before its staleAfter → not stale, however old; past it → stale, however new");
  eq([until("soon", 120000), until("soon", 30000), until(null, 120000), until(at(-60000), 30000), until(at(25 * 3600000), 120000), until(at(23 * 3600000), 120000)], [true, false, true, false, true, false],
    "readDoc: a staleAfter not a date, before generatedAt or over 24 h past it is not believed → maxAgeMs");
  fs.writeFileSync(f, " ".repeat(D.READ_MAX + 1));
  eq(D.readDoc(f, "pdk.accounts"), null, "readDoc: a file past READ_MAX → null (never read)");
  eq(D.readDoc(path.join(d, "none.json"), "pdk.accounts"), null, "readDoc: no file → null");
}

// ---- writing -------------------------------------------------------------------------------------------------------------------
{
  const d = H.tmpDir("wr-");
  ok(D.writeDoc(d, "p.json", "pdk.projects", "desc", { a: 1 }, { now: NOW }), "writeDoc: written in an existing folder");
  const doc = read(path.join(d, "p.json"));
  eq(Object.keys(doc), ["schema", "version", "generatedAt", "source", "description", "data"], "…the envelope's keys, in order");
  eq([doc.schema, doc.version, doc.generatedAt, doc.data, /^dev-master-operator \d+\.\d+\.\d+$/.test(doc.source)], ["pdk.projects", 1, "2026-12-22T10:00:00.000Z", { a: 1 }, true],
    "…its schema, version 1, generatedAt in UTC, the data, the source with this plugin's version");
  eq(fs.readdirSync(d), ["p.json"], "…no temp file left beside it");
  ok(D.writeDoc(d, "p.json", "pdk.projects", "desc", { a: 2 }) && read(path.join(d, "p.json")).data.a === 2, "writeDoc: its own schema's file is replaced");
  fs.writeFileSync(path.join(d, "o.json"), envelope("pdk.accounts", { mine: true }));
  fs.writeFileSync(path.join(d, "x.json"), "not json at all");
  eq([D.writeDoc(d, "o.json", "pdk.projects", "d", {}), read(path.join(d, "o.json")).data, D.writeDoc(d, "x.json", "pdk.projects", "d", {}), fs.readFileSync(path.join(d, "x.json"), "utf8")],
    [false, { mine: true }, false, "not json at all"], "writeDoc: a file of another schema, or not JSON, is someone else's — left as it was");
  // valid JSON of its own schema, only too big: the size alone refuses it
  const big = envelope("pdk.projects", { pad: "x".repeat(D.READ_MAX) });
  fs.writeFileSync(path.join(d, "big.json"), big);
  ok(Buffer.byteLength(big) > D.READ_MAX && D.writeDoc(d, "big.json", "pdk.projects", "d", {}) === false && fs.readFileSync(path.join(d, "big.json"), "utf8") === big,
    "writeDoc: a file past READ_MAX is left, even of its own schema (never read whole)");
  eq(D.writeDoc(path.join(d, "none"), "p.json", "pdk.projects", "d", {}), false, "writeDoc: no folder → false (never created)");
  ok(!H.exists(path.join(d, "none")), "…and none is made");
  if (linkOk) {
    const t = H.tmpDir("tg-");
    fs.symlinkSync(t, path.join(d, "l.json"), "junction");
    ok(D.writeDoc(d, "l.json", "pdk.projects", "d", {}) === false && fs.readdirSync(t).length === 0, "writeDoc: a link in the file's place → false, nothing written through it");
  } else H.skip("writeDoc refuses a link", "no links here");
}

// ---- the run-end record ----------------------------------------------------------------------------------------------------------
{
  const d = H.tmpDir("runs-");
  ok(D.recordRunEnd({ project: "C:/p", sessionId: SID, text: "ended: done" }, { dir: d, now: NOW }), "recordRunEnd: written where the folder exists");
  const doc = read(path.join(d, "runs.json"));
  eq([doc.schema, doc.data.runs], ["pdk.runs", [{ project: "C:/p", session: hash(SID), endedAt: "2026-12-22T10:00:00.000Z", text: "ended: done" }]],
    "…schema pdk.runs: the project, the session as a hash (never its id), when, the text");
  ok(!JSON.stringify(doc).includes(SID), "…the session id itself appears nowhere in the file");
  for (let i = 0; i < D.RUNS_MAX + 5; i++) D.recordRunEnd({ project: "p" + i, sessionId: SID, text: "x".repeat(3000) }, { dir: d, now: NOW + i });
  const runs = read(path.join(d, "runs.json")).data.runs;
  eq([runs.length, runs[0].project, runs[runs.length - 1].project, runs[0].text.length], [D.RUNS_MAX, "p5", "p" + (D.RUNS_MAX + 4), 1024],
    "…the newest RUNS_MAX kept, newest last; each text cut at 1024 characters");
  const none = path.join(H.tmpDir("nr-"), "nothing");
  ok(D.recordRunEnd({ project: "p", sessionId: SID, text: "t" }, { dir: none }) === false && !H.exists(none), "recordRunEnd: no folder → nothing written, no folder made");
  ok(D.recordRunEnd({ project: "p", sessionId: SID, text: "t" }) === false && !H.exists(process.env.DEV_MASTER_OPERATOR_DATA_DIR), "recordRunEnd with no dir given reads the env's folder (here: none, so nothing)");
  const o = H.tmpDir("ro-");
  fs.writeFileSync(path.join(o, "runs.json"), envelope("someone.else", { keep: 1 }));
  ok(D.recordRunEnd({ project: "p", sessionId: SID, text: "t" }, { dir: o }) === false && read(path.join(o, "runs.json")).data.keep === 1, "recordRunEnd: a runs.json of another schema is left as it was");
}

// ---- two runs ending at once (1.3.1): the lock, and a file another program holds open -------------------------------------------------
{
  const rec = (dir, project, opts = {}) => D.recordRunEnd({ project, sessionId: SID, text: "t" }, { dir, ...opts });
  const names = (dir) => read(path.join(dir, "runs.json")).data.runs.map((r) => r.project);
  // 8 real processes, let go together, 5 records each
  const d = H.tmpDir("lk-");
  const w = H.tmpDir("lw-");
  fs.writeFileSync(path.join(w, "child.js"), [
    '"use strict";',
    'const fs = require("fs"); const [lib, dir, id, go] = process.argv.slice(2); const D = require(lib);',
    'process.stdout.write("ready"); while (!fs.existsSync(go)) { /* all start together */ }',
    'for (let i = 0; i < 5; i++) D.recordRunEnd({ project: id + "-" + i, sessionId: id, text: "t" }, { dir });',
  ].join("\n"));
  fs.writeFileSync(path.join(w, "driver.js"), [
    '"use strict";',
    'const cp = require("child_process"); const [lib, dir, go] = process.argv.slice(2); let ready = 0;',
    'for (let k = 0; k < 8; k++) { const c = cp.spawn(process.execPath, [require("path").join(__dirname, "child.js"), lib, dir, "p" + k, go], { windowsHide: true });',
    '  c.stdout.on("data", () => { if (++ready === 8) require("fs").writeFileSync(go, ""); }); }',
  ].join("\n"));
  const r = spawnSync(process.execPath, [path.join(w, "driver.js"), path.join(H.ROOT, "lib", "data.js"), d, path.join(w, "go")], { encoding: "utf8", windowsHide: true, timeout: 60000 });
  const got = names(d);
  eq([r.status, got.length, new Set(got).size], [0, 40, 40], "8 processes recording 5 ends each at once → the 40 entries, none lost");
  eq(fs.readdirSync(d), ["runs.json"], "…no lock and no temp file left");
  // a lock left by a process that died is removed; one held by another process is waited for, then written past, and left to it
  const lock = path.join(d, "runs.json.lock");
  let slept = 0;
  const sleep = (ms) => { slept += ms; };
  fs.writeFileSync(lock, "dead");
  const old = new Date(Date.now() - D.LOCK_OLD_MS - 5000);
  fs.utimesSync(lock, old, old);
  ok(rec(d, "after-dead", { sleep }) && names(d).pop() === "after-dead" && !H.exists(lock) && slept === 0, "a lock older than LOCK_OLD_MS → removed at once, the record written");
  fs.writeFileSync(lock, "other");
  ok(rec(d, "past-held", { sleep }) && names(d).pop() === "past-held" && slept >= 1900 && slept <= 2100 && fs.readFileSync(lock, "utf8") === "other",
    "a lock held by another → about 2 s waited, then written all the same; its lock is left to it");
  fs.unlinkSync(lock);
  slept = 0;
  let freed = false;
  ok((fs.writeFileSync(lock, "other"), rec(d, "freed", { sleep: (ms) => { slept += ms; if (!freed) { freed = true; fs.unlinkSync(lock); } } })) && slept === 25 && !H.exists(lock), "a lock let go → taken at the next look, and removed after");
  // our lock taken over while we wrote (we took longer than LOCK_OLD_MS): the one there now is another's, never removed
  const over = { ...fs, renameSync: (a, b) => { fs.writeFileSync(lock, "taken over"); fs.renameSync(a, b); } };
  ok(rec(d, "slow", { sleep, fs: over }) && fs.readFileSync(lock, "utf8") === "taken over", "a lock another took over while this one wrote → left to it");
  fs.unlinkSync(lock);
  // the rename refused because a program has the file open (Windows): tried again, a few times
  const busy = (n, code) => { let left = n; return { ...fs, renameSync: (a, b) => { if (left-- > 0) throw Object.assign(new Error(code), { code }); fs.renameSync(a, b); } }; };
  ok(rec(d, "busy", { sleep, fs: busy(3, "EPERM") }) && names(d).pop() === "busy", "a rename refused while the file is open elsewhere → tried again, written");
  slept = 0;
  eq([rec(d, "never", { sleep, fs: busy(99, "EBUSY") }), names(d).includes("never"), slept, fs.readdirSync(d)], [false, false, 700, ["runs.json"]],
    "…a bounded number of times (0.7 s in all); the old file and no temp file left");
  slept = 0;
  eq([rec(d, "other", { sleep, fs: busy(1, "EXDEV") }), slept], [false, 0], "…for a busy file only: another error is not tried again");
}

// ---- the bell: the record, and the "resumed" toast ---------------------------------------------------------------------------------
{
  const row = (plant, raw, dataDir) => {
    const dir = H.tmpDir("bell-");
    if (plant) plant(dir);
    const rec = H.recorder();
    decide(raw, { tmpdir: dir, toast: rec.toast, locale: "en-US", dataDir });
    return rec.calls;
  };
  const dd = H.tmpDir("bd-");
  const calls = row((d) => H.writeNotice(d, SID, "ended: all done"), H.payload(SID, { cwd: "C:/proj" }), dd);
  const runs = read(path.join(dd, "runs.json")).data.runs;
  eq([calls, runs.map((r) => [r.project, r.session, r.text])], [[[T.TITLE, "ended: all done"]], [["C:/proj", hash(SID), "ended: all done"]]],
    "a run's end shown → the toast, and one runs.json entry: the payload's cwd, the session's hash, the notice");
  const stop = row((d) => H.writeNotice(d, SID, "stop end"), H.payload(SID, { hook_event_name: "Stop" }), dd);
  ok(stop.length === 1 && read(path.join(dd, "runs.json")).data.runs.length === 2, "…the Stop's notice too (a second entry)");
  const before = fs.readFileSync(path.join(dd, "runs.json"), "utf8");
  const w = row((d) => H.writeGrant(d, SID), H.payload(SID), dd);
  ok(w.length === 1 && w[0][1] === T.WAITING.en && fs.readFileSync(path.join(dd, "runs.json"), "utf8") === before, "the waiting toast records nothing (only a run's end does)");
  const r = row((d) => H.writeGrant(d, SID), H.payload(SID, { notification_type: "quota_auto_resume_fired" }), dd);
  eq(r, [[T.TITLE, T.RESUMED.en]], "quota_auto_resume_fired with the grant on → the resumed toast");
  ok(fs.readFileSync(path.join(dd, "runs.json"), "utf8") === before, "…which records nothing");
  eq(row(null, H.payload(SID, { notification_type: "quota_auto_resume_fired" }), dd), [], "quota_auto_resume_fired with no grant → silent");
  const nd = path.join(H.tmpDir("bn-"), "absent");
  const n = row((d) => H.writeNotice(d, SID, "ended"), H.payload(SID), nd);
  ok(n.length === 1 && !H.exists(nd), "no data folder → the toast still rings, nothing is made");
  const pt = H.tmpDir("bp-");
  const rp = (() => { const dir = H.tmpDir("bell-"); H.writeGrant(dir, SID); const rec = H.recorder(); decide(H.payload(SID, { notification_type: "quota_auto_resume_fired" }), { tmpdir: dir, toast: rec.toast, locale: "pt-PT", dataDir: pt }); return rec.calls; })();
  eq(rp, [[T.TITLE, T.RESUMED.pt]], "the resumed toast in the machine's language (pt-PT → PT)");
}

// ---- the words ---------------------------------------------------------------------------------------------------------------------
{
  eq(Object.keys(T.RESUMED), ["en", "pt", "pt-BR", "es"], "RESUMED: EN / PT / PT-BR / ES, as WAITING");
  eq([T.resumed("en-GB"), T.resumed("pt-BR"), T.resumed("es-ES"), T.resumed("fr-FR")], [T.RESUMED.en, T.RESUMED["pt-BR"], T.RESUMED.es, T.RESUMED.en],
    "resumed(locale) reads the locale as waiting does (another language → EN)");
  ok(Object.values(T.RESUMED).every((s) => /dev-spec autopilot/.test(s) && s.length < 120), "each sentence names the dev-spec autopilot and stays short (one toast line)");
}

// ---- /operate's script -------------------------------------------------------------------------------------------------------------
// a stand-in dev-spec CLI: answers `run plan`, `run report` and `list` from a JSON file beside it (keyed by the command's words)
function fakeCli(answers) {
  const d = H.tmpDir("cli-");
  fs.writeFileSync(path.join(d, "answers.json"), JSON.stringify(answers));
  const f = path.join(d, "dev-spec.js");
  fs.writeFileSync(f, [
    '"use strict";',
    'const a = require(require("path").join(__dirname, "answers.json"));',
    'const args = process.argv.slice(2); const k = args.filter((x) => !x.startsWith("--")).slice(0, 2).join(" ").replace(/ [^ ]*[\\\\/].*$/, "");',
    'const i = args.indexOf("--project"); require("fs").appendFileSync(require("path").join(__dirname, "calls.log"), JSON.stringify(args) + "\\n");',
    'process.stdout.write(JSON.stringify(a[k] || a[args[0]] || { error: "unknown " + k }));',
  ].join("\n"));
  return f;
}
{
  eq(OP.parse(["all", "C:/x", "--dev-spec", "C:/c.js"]), { cmd: "all", pos: ["C:/x"], flags: { "dev-spec": "C:/c.js" } }, "parse: the command, its folder, --dev-spec's value");
  const proj = H.tmpDir("op-");
  const plan = { ok: true, lang: "en", queue: [{ feature: "login", next: "do", stops: [] }], skipped: [], approvalGuard: "ask", line: "/executeTask --autopilot run",
    estimate: { tasks: 6, minutesPerTask: 10, minutes: 60, samples: 3 }, watchdog: true, launch: {} };
  const cli = fakeCli({ "run plan": plan, "run report": { ok: true, found: true, at: "2026-12-21T22:00:00.000Z", end: null, away: false, features: [] } });
  const dd = H.tmpDir("opd-");
  const cfg = path.join(H.tmpDir("cfg-"), ".claude-conta2");
  fs.writeFileSync(path.join(dd, "accounts.json"), envelope("pdk.accounts", { accounts: [{ id: "c2", name: "Conta 2", configDir: cfg, limits: [{ kind: "session", name: "5h", usedPercent: 40, resetsAt: "2026-12-22T12:00:00.000Z" }] }], recommended: "c2" }, new Date().toISOString()));
  fs.writeFileSync(path.join(dd, "capacity.json"), envelope("pdk.capacity", { accounts: [{ id: "c2", hoursLeft: 0.5 }] }, new Date().toISOString()));
  const env = { DEV_MASTER_OPERATOR_DATA_DIR: dd, CLAUDE_CONFIG_DIR: cfg };
  const c = OP.check({ flags: { "dev-spec": cli, project: proj }, pos: [] }, env);
  const by = Object.fromEntries(c.items.map((i) => [i.id, i]));
  eq(c.items.map((i) => i.id), ["dev-spec", "queue", "watchdog", "approval-guard", "git", "run-open", "disk", "capacity", "security"], "check: its items, in order");
  eq([by["dev-spec"].ok, by.queue.ok, by.queue.count, by.watchdog.ok, by["approval-guard"].level, by.git.ok, by["run-open"].ok, by.capacity.ok, by.capacity.needMinutes, by.capacity.haveMinutes],
    [true, true, 1, true, "ask", null, false, false, 60, 30],
    "check: dev-spec answers; one queued; the watchdog on; the guard's level; no git here → unknown; a run with no end → not ok; 30 min left < the 60 estimated → not ok");
  eq([c.account.id, c.account.limits[0].usedPercent, c.recommended, c.data.stale], ["c2", 40, "c2", false], "check: this session's account by CLAUDE_CONFIG_DIR, its limits, the recommended one");
  const none = OP.check({ flags: { "dev-spec": path.join(proj, "no-cli.js"), project: proj }, pos: [] }, { DEV_MASTER_OPERATOR_DATA_DIR: path.join(proj, "absent") });
  eq(none.items.map((i) => [i.id, i.ok]).filter(([id]) => id !== "disk"), [["dev-spec", false], ["queue", null], ["watchdog", null], ["approval-guard", null], ["git", null], ["run-open", null], ["capacity", null], ["security", null]],
    "check: no dev-spec CLI and no data → dev-spec not ok, every other item unknown (never ok)");
  ok(none.account === null && none.data.dir === null, "…no account, no data folder");
  // 1.4.0: dev-guardian's last result on this project, by the shared folder's security.json — a pass counts only while the code is the same
  const secAt = (projects, more = {}, neverChecked = []) => {
    fs.writeFileSync(path.join(dd, "security.json"), JSON.stringify({ ...JSON.parse(envelope("pdk.security", { projects, neverChecked }, new Date().toISOString())), ...more }));
    const r = OP.check({ flags: { "dev-spec": cli, project: proj }, pos: [] }, env);
    return r.items.find((i) => i.id === "security");
  };
  const one = (result, changedSince, more) => ({ folder: proj, name: "p", result, blocking: 0, checkedAt: "2026-12-20T10:00:00.000Z", changedSince, ...more });
  eq([by.security, c.data.security], [{ id: "security", ok: null, result: "unknown" }, false], "check: no security.json → security unknown, never ok");
  eq(secAt([one("blocked", true, { blocking: 3 })]), { id: "security", ok: false, result: "blocked", blocking: 3, checkedAt: "2026-12-20T10:00:00.000Z", changedSince: true },
    "check: dev-guardian's last result blocked → not ok, with how many problems and when");
  eq([secAt([one("passed", false)]).ok, secAt([one("passed", true)]).ok, secAt([one("passed", null)]).ok, secAt([one("passed", false)], { generatedAt: new Date(Date.now() - 3600000).toISOString(), staleAfter: new Date(Date.now() - 1000).toISOString() }).ok],
    [true, null, null, null], "check: a pass is ok only while the code is known to be the same, by a file still good");
  eq([secAt([one("incomplete", false)]).ok, secAt([one("scanned", false)]).ok, secAt([one("passed", false, { folder: path.join(proj, "other") })]).result, secAt([], {}, [proj])],
    [null, null, "unknown", { id: "security", ok: null, result: "never" }], "check: an unfinished check, one without a verdict, another project's, none at all → unknown");
  fs.unlinkSync(path.join(dd, "security.json"));
  // old data: capacity unknown, stale said
  const capAt = (ageMin, more) => {
    const e = { ...JSON.parse(envelope("pdk.capacity", { accounts: [{ id: "c2", hoursLeft: 9 }] }, new Date(Date.now() - ageMin * 60000).toISOString())), ...more };
    fs.writeFileSync(path.join(dd, "capacity.json"), JSON.stringify(e));
    const r = OP.check({ flags: { "dev-spec": cli, project: proj }, pos: [] }, env);
    return [r.items.find((i) => i.id === "capacity").ok, r.data.stale];
  };
  eq([capAt(36), capAt(17)], [[null, true], [true, false]],
    "check: the capacity older than 35 minutes → unknown, data.stale; 17 minutes (the publisher's window closed: one read in 15) → read");
  eq([capAt(90, { staleAfter: new Date(Date.now() + 60000).toISOString() }), capAt(2, { staleAfter: new Date(Date.now() - 1000).toISOString() })], [[true, false], [null, true]],
    "check: the file's own staleAfter decides (a publisher that writes once an hour)");
}
{
  // all: the projects under a folder (itself, two levels), their features, last run and handover; projects.json where the folder exists
  const root = H.tmpDir("all-");
  const mk = (rel) => { const d = path.join(root, rel); fs.mkdirSync(d, { recursive: true }); return d; };
  mk("a/.specs"); mk("b/c/.specs"); mk("node_modules/x/.specs"); mk(".hidden/.specs"); mk("d/e/f/.specs");
  const h = mk("g/.handoff");
  fs.writeFileSync(path.join(h, "LATEST.md"), "# Handover — g\n\n## Done\n- x\n\n## Next step\nRun the   suite\nthen merge.\n\n## Other\nno\n");
  const cli = fakeCli({ list: { features: [{ name: "f1", kind: "feature", phase: "tasks", tasks: 4, tasksDone: 1, extra: "dropped" }] }, "run report": { ok: true, found: false } });
  const dd = H.tmpDir("alld-");
  const out = OP.all({ pos: [root], flags: { "dev-spec": cli } }, { DEV_MASTER_OPERATOR_DATA_DIR: dd });
  eq(out.projects.map((p) => path.relative(root, p.folder).split(path.sep).join("/")), ["a", "b/c", "g"],
    "all: the projects two levels down, by name — never node_modules, a dot folder or deeper");
  eq(out.projects[0].features, [{ name: "f1", kind: "feature", phase: "tasks", tasks: 4, tasksDone: 1 }], "…each one's features from dev-spec's list (its fields, no other)");
  eq(out.projects[2].handoff, { title: "Handover — g", next: "Run the suite then merge." }, "…a handover's title and next step (spaces folded)");
  ok(out.written === path.join(dd, "projects.json") && read(out.written).schema === "pdk.projects" && read(out.written).data.projects.length === 3, "…written to projects.json where the data folder exists");
  const nd = path.join(root, "absent");
  const out2 = OP.all({ pos: [root], flags: { "dev-spec": cli } }, { DEV_MASTER_OPERATOR_DATA_DIR: nd });
  ok(out2.written === null && !H.exists(nd), "…and nothing where it does not (no folder made)");
}
{
  // the script as a process: one JSON document on stdout; a wrong command → ok false with its usage
  const r = spawnSync(process.execPath, [path.join(H.ROOT, "scripts", "operate.js"), "nope"], { encoding: "utf8", windowsHide: true, timeout: 30000 });
  const j = JSON.parse(r.stdout);
  ok(r.status === 0 && j.ok === false && /^usage: operate\.js check/.test(j.error), "operate.js as a process: one JSON document; an unknown command → ok false, its usage");
}

H.done();
