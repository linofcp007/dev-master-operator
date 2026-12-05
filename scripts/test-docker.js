#!/usr/bin/env node
"use strict";

/**
 * Runs the test suite (scripts/test-runner.js) inside Linux containers — locally, with your own Docker; no hosted service. The
 * plugin is developed on Windows: this is its Linux / POSIX run (FIFOs, links, executable bits, notify-send's lookup) before a
 * release.
 *
 *   npm run test:docker
 *   node scripts/test-docker.js [--image <name>]... [--jobs <n>] [--help]
 *
 * Each image: `docker run --rm --init --network none --user 1000:1000 -v <repo>:/repo:ro <image> sh -c "<copy> && node
 * scripts/test-runner.js"` — the repository mounted READ-ONLY, copied (without .git) into the container's own file system, the suite
 * run there as an unprivileged user with no network. Nothing is installed here and nothing is written into the repository. An image
 * that is not local is pulled once (that needs network). Default images: node:18-alpine (package.json's engines floor, musl),
 * node:22-bookworm-slim, node:24-alpine, node:26-trixie-slim (glibc and musl LTS lines).
 * Exit: 0 every image passed · 1 one failed (or could not be prepared) · 2 Docker is not available, or a usage error.
 * Full logs: <os.tmpdir()>/dev-master-operator-docker/<image>.log.
 */

const { spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const DEFAULT_IMAGES = ["node:18-alpine", "node:22-bookworm-slim", "node:24-alpine", "node:26-trixie-slim"];
const TIMEOUT_MS = 10 * 60 * 1000;
const LOG_DIR = path.join(os.tmpdir(), "dev-master-operator-docker");
const USAGE = `usage: node scripts/test-docker.js [--image <name>]... [--jobs <n>]
Runs scripts/test-runner.js inside Linux containers (the repository mounted read-only and copied in; --network none; uid 1000).
  --image <name>  a Docker image with Node >= 18 (repeatable; replaces the defaults: ${DEFAULT_IMAGES.join(", ")})
  --jobs <n>      the suite's --jobs inside each container
Exit: 0 all passed · 1 an image failed · 2 Docker is not available (or a usage error).`;

function usageError(msg) {
  console.error(`test-docker: ${msg}\n\n${USAGE}`);
  process.exit(2);
}
function parseArgs(argv) {
  const o = { images: [], jobs: 0 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const val = () => {
      const v = a.includes("=") ? a.slice(a.indexOf("=") + 1) : argv[++i];
      if (v == null || v === "" || v.startsWith("--")) usageError(`${a.split("=")[0]} needs a value`);
      return v;
    };
    if (a === "--help" || a === "-h") { console.log(USAGE); process.exit(0); }
    else if (a === "--image" || a.startsWith("--image=")) o.images.push(val());
    else if (a === "--jobs" || a.startsWith("--jobs=")) {
      const n = val();
      if (!/^[1-9]\d*$/.test(n)) usageError(`--jobs needs a whole number >= 1 (got '${n}')`);
      o.jobs = +n;
    } else usageError(`unknown argument '${a}'`);
  }
  if (!o.images.length) o.images = DEFAULT_IMAGES.slice();
  return o;
}

const docker = (args, opts = {}) => spawnSync("docker", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, windowsHide: true, ...opts });
const firstLine = (s) => String(s || "").trim().split(/\r?\n/)[0] || "";

// The container's command: copy the repository (without .git) into the container's own file system, then run the suite there.
function suiteCommand(o) {
  const jobs = o.jobs ? ` --jobs ${o.jobs}` : "";
  return ["sh", "-c", `mkdir -p /tmp/dmo && cd /repo && tar --exclude=./.git -cf - . | tar -C /tmp/dmo -xf - && cd /tmp/dmo && exec node scripts/test-runner.js${jobs}`];
}

let runs = 0;
function main() {
  const o = parseArgs(process.argv.slice(2));
  const v = docker(["version", "--format", "{{.Server.Version}}|{{.Server.Os}}"]);
  if (v.error || v.status !== 0) {
    console.error(`test-docker: Docker is not available (${v.error ? (v.error.code === "ENOENT" ? "no docker command on PATH" : v.error.message) : firstLine(v.stderr) || "docker version failed"}).\nThe suite still runs natively: npm test`);
    process.exit(2);
  }
  const [version, osType] = String(v.stdout).trim().split("|");
  if (osType !== "linux") { console.error(`test-docker: Docker runs ${osType || "unknown"} containers — switch it to Linux containers`); process.exit(2); }
  fs.mkdirSync(LOG_DIR, { recursive: true });
  console.log(`dev-master-operator — the suite in Linux containers (Docker ${version}) · repo ${ROOT} → /repo (read-only, copied in) · --network none · uid 1000\n`);
  const rows = [];
  for (const image of o.images) {
    if (docker(["image", "inspect", "--format", "{{.Id}}", image]).status !== 0) {
      console.log(`  pulling ${image} (once — needs network)…`);
      if (docker(["pull", image], { stdio: ["ignore", "inherit", "inherit"] }).status !== 0) { rows.push({ image, ok: false, line: "could not pull the image" }); continue; }
    }
    const name = `dmo-test-${process.pid}-${++runs}`;
    const t0 = Date.now();
    const r = docker(["run", "--rm", "--init", "--name", name, "--network", "none", "--user", "1000:1000", "-e", "HOME=/tmp", "-v", `${ROOT}:/repo:ro`, "-w", "/repo", image, ...suiteCommand(o)], { timeout: TIMEOUT_MS });
    if (r.error) docker(["rm", "-f", name]);
    const out = (r.stdout || "") + (r.stderr || "");
    const log = path.join(LOG_DIR, image.replace(/[^A-Za-z0-9._-]+/g, "-") + ".log");
    fs.writeFileSync(log, out);
    const m = out.match(/\n(\d+) passed, (\d+) failed\s*$/);
    const skipped = (out.match(/^ {2}skip - /gm) || []).length;
    const ok = !!m && +m[2] === 0 && r.status === 0;
    const line = m ? `${m[1]} passed, ${m[2]} failed${skipped ? `, ${skipped} skipped` : ""}` : `no total line — exit ${r.status}${r.error ? ` (${r.error.code === "ETIMEDOUT" ? "timed out" : r.error.message})` : ""}`;
    console.log(`${ok ? "✓" : "✗"} ${image.padEnd(24)} ${line}  (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    if (!ok) {
      const fails = out.split(/\r?\n/).filter((l) => /^ {2}FAIL - /.test(l));
      (fails.length ? fails : out.trim().split(/\r?\n/).slice(-8)).slice(0, 30).forEach((l) => console.log("      " + l.slice(0, 300)));
      console.log(`      full log: ${log}`);
    }
    rows.push({ image, ok, line });
  }
  const bad = rows.filter((r) => !r.ok).length;
  console.log(bad ? `\n${bad} of ${rows.length} image(s) failed.` : `\nAll ${rows.length} image(s) passed.`);
  process.exitCode = bad ? 1 : 0;
}

if (require.main === module) main();
else module.exports = { parseArgs, suiteCommand, DEFAULT_IMAGES };
