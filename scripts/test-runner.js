#!/usr/bin/env node
"use strict";

/**
 * dev-master-operator — the test runner (zero-dependency: Node core only). No hosted CI: the suite runs here and in local Docker
 * (scripts/test-docker.js).
 *
 * Every tests/NN-<area>.js file runs in its OWN process, hermetic: a fresh, empty temp folder as its working folder AND as its
 * TMP / TEMP / TMPDIR (os.tmpdir() — the folder where the hook names dev-spec's files — is that folder, so a test never sees a real
 * session's notice), and none of the shell's variables that steer Claude Code, dev-spec, this plugin or Node (CLAUDE_*, CLAUDECODE,
 * DEV_SPEC_*, SPEC_PROJECT_DIR, DEV_MASTER_OPERATOR_*, NODE_OPTIONS and Node's other loader variables) — but the shared data folder
 * (1.3.0), DEV_MASTER_OPERATOR_DATA_DIR, set to a folder inside the temp one that does not exist: a test never writes the user's
 * ~/.pdk/dados (a test that wants the folder makes one and names it). A file prints `  ok - …`,
 * `  FAIL - …` and `  skip - …` lines and, LAST, `N passed, M failed` (tests/harness.js done()). The runner prints every file's
 * output in file order, then ONE total — the LAST line, `N passed, M failed` (scripts/test-docker.js reads it). A file that dies, hangs
 * past FILE_TIMEOUT_MS or ends without its total fails the suite.
 *
 *   node scripts/test-runner.js [--only <NN|name>[,…]]... [--jobs <n>] [--list]
 */

const { spawn, spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const TESTS = path.join(ROOT, "tests");
const RE_TEST_FILE = /^(\d{2})-([a-z0-9]+(?:-[a-z0-9]+)*)\.js$/;
const RE_TOTAL = /\n(\d+) passed, (\d+) failed\s*$/;
const FILE_TIMEOUT_MS = 120 * 1000;
const RE_STEERING_ENV = /^(?:CLAUDE_\w*|CLAUDECODE|DEV_SPEC_\w*|SPEC_PROJECT_DIR|SPEC_MCP_\w*|DEV_MASTER_OPERATOR_\w*|DEV_GUARDIAN_CLI|NODE_(?:OPTIONS|PATH|DEBUG|DEBUG_NATIVE|V8_COVERAGE|COMPILE_CACHE|PRESERVE_SYMLINKS(?:_MAIN)?|NO_WARNINGS|REDIRECT_WARNINGS)|TMP|TEMP|TMPDIR)$/i;

const USAGE = `usage: node scripts/test-runner.js [--only <NN|name>[,…]]... [--jobs <n>] [--list]
Runs tests/NN-<area>.js, each in its own hermetic process.
  --only <x>   only these files: by number (03) or name (toast, 03-toast) — comma-separated or repeated
  --jobs <n>   at most n processes at once (default: one per CPU)
  --list       the files; runs nothing
Exit: 0 all passed · 1 a test failed or a file died · 2 a usage error.`;

function usageError(msg) {
  console.error(`${msg}\n\n${USAGE}`);
  process.exit(2);
}
function parseArgs(argv) {
  const o = { only: [], jobs: 0, list: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const val = () => {
      const v = a.includes("=") ? a.slice(a.indexOf("=") + 1) : argv[++i];
      if (v == null || v === "" || v.startsWith("--")) usageError(`${a.split("=")[0]} needs a value`);
      return v;
    };
    if (a === "--help" || a === "-h") { console.log(USAGE); process.exit(0); }
    else if (a === "--list") o.list = true;
    else if (a === "--only" || a.startsWith("--only=")) {
      const tokens = val().split(",").map((t) => t.trim()).filter(Boolean);
      if (!tokens.length) usageError("--only needs a file number or name");
      o.only.push(...tokens);
    } else if (a === "--jobs" || a.startsWith("--jobs=")) {
      const n = val();
      if (!/^[1-9]\d*$/.test(n)) usageError(`--jobs needs a whole number >= 1 (got '${n}')`);
      o.jobs = +n;
    } else usageError(`unknown argument '${a}'`);
  }
  return o;
}

// A token names a file by its number (03), its full stem (03-toast) or its name (toast).
const matches = (file, token) => {
  const [, nn, name] = RE_TEST_FILE.exec(file);
  const t = path.basename(token).replace(/\.js$/, "").toLowerCase();
  return t === nn || t === `${nn}-${name}` || t === name;
};

// This process's environment without the steering variables, with `tmp` as the temp folder.
function hermeticEnv(tmp) {
  const env = {};
  for (const [k, v] of Object.entries(process.env)) if (!RE_STEERING_ENV.test(k)) env[k] = v;
  // (1.5.0) HOME / USERPROFILE too: /learn reads and writes the accounts under the home folder — a test never sees the user's
  return { ...env, TMP: tmp, TEMP: tmp, TMPDIR: tmp, HOME: path.join(tmp, "no-home"), USERPROFILE: path.join(tmp, "no-home"), DEV_MASTER_OPERATOR_DATA_DIR: path.join(tmp, "no-data-folder") };
}
function killTree(kid) {
  try {
    if (process.platform === "win32" && kid.pid) spawnSync("taskkill", ["/pid", String(kid.pid), "/T", "/F"], { stdio: "ignore", timeout: 30000 });
    else kid.kill("SIGKILL");
  } catch { try { kid.kill(); } catch { /* gone */ } }
}

// One file in its own process → { file, out, code, ms, timedOut }.
function runFile(file) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "dmo-test-")));
    let out = "", timedOut = false, kid;
    const done = (code) => {
      try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); } catch { /* best effort */ }
      resolve({ file, out, code, ms: Date.now() - t0, timedOut });
    };
    try {
      kid = spawn(process.execPath, [path.join(TESTS, file)], { cwd: tmp, env: hermeticEnv(tmp), stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    } catch (e) {
      out = `could not start: ${e.message}\n`;
      return done(1);
    }
    const timer = setTimeout(() => { timedOut = true; killTree(kid); }, FILE_TIMEOUT_MS);
    kid.stdout.on("data", (d) => { out += d; });
    kid.stderr.on("data", (d) => { out += d; });
    kid.on("error", (e) => { out += `\n${e.message}\n`; });
    kid.on("close", (code) => { clearTimeout(timer); done(code); });
  });
}

function main() {
  const o = parseArgs(process.argv.slice(2));
  const all = fs.readdirSync(TESTS).filter((f) => RE_TEST_FILE.test(f)).sort();
  if (o.list) { for (const f of all) console.log(f); return; }
  const unknown = o.only.filter((t) => !all.some((f) => matches(f, t)));
  if (unknown.length) usageError(`no test file matches ${unknown.map((t) => `'${t}'`).join(", ")} (see --list)`);
  const files = o.only.length ? all.filter((f) => o.only.some((t) => matches(f, t))) : all;
  const jobs = Math.max(1, Math.min(files.length, o.jobs || os.cpus().length || 2));
  const results = new Array(files.length);
  let next = 0;
  const worker = async () => {
    while (next < files.length) {
      const i = next++;
      results[i] = await runFile(files[i]);
    }
  };
  const t0 = Date.now();
  Promise.all(Array.from({ length: jobs }, worker)).then(() => {
    let passed = 0, failed = 0;
    for (const r of results) {
      console.log(`# ${r.file} (${(r.ms / 1000).toFixed(1)} s)`);
      const m = RE_TOTAL.exec(r.out);
      process.stdout.write(m ? r.out.slice(0, m.index).replace(/\s+$/, "") + "\n" : r.out);
      if (m) { passed += +m[1]; failed += +m[2]; }
      if (!m || r.code !== 0 && +m[2] === 0) {
        failed++;
        console.log(`  FAIL - ${r.file} ${r.timedOut ? `still running after ${FILE_TIMEOUT_MS / 1000} s (killed)` : `exited with code ${r.code} without a clean total`}`);
      }
    }
    const skipped = results.reduce((n, r) => n + (r.out.match(/^ {2}skip - /gm) || []).length, 0);
    console.log(`\n# ${files.length} file(s), ${((Date.now() - t0) / 1000).toFixed(1)} s${skipped ? `, ${skipped} skipped` : ""}`);
    console.log(`\n${passed} passed, ${failed} failed`);
    process.stdout.write("", () => process.exit(failed ? 1 : 0));
  });
}

if (require.main === module) main();
module.exports = { hermeticEnv, RE_STEERING_ENV, RE_TOTAL, RE_TEST_FILE, matches };
