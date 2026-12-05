"use strict";

// --require'd into a spawned hook by the tests (never shipped into a hook's own run): child_process.spawnSync is RECORDED and never
// run (no real toast while testing); every fs.*Sync call whose first argument is a path under DMO_TEST_UNDER is counted; at exit the
// loaded modules and the counts are written. One JSON object per line to DMO_TEST_LOG (a file outside DMO_TEST_UNDER).
const fs = require("fs");
const cp = require("child_process");

const LOG = process.env.DMO_TEST_LOG;
const UNDER = process.env.DMO_TEST_UNDER || "\u0000";
const append = fs.appendFileSync;
const log = (o) => { if (LOG) append(LOG, JSON.stringify(o) + "\n"); };
const counts = {};

for (const key of Object.keys(fs)) {
  const orig = fs[key];
  if (typeof orig !== "function" || !/Sync$/.test(key)) continue;
  fs[key] = function (p, ...rest) {
    if (typeof p === "string" && p.startsWith(UNDER)) counts[key] = (counts[key] || 0) + 1;
    return orig.call(this, p, ...rest);
  };
}
cp.spawnSync = (file, args, opts = {}) => {
  const env = opts.env || {};
  log({ ev: "spawn", file, args, title: env.DEV_MASTER_OPERATOR_TOAST_TITLE, body: env.DEV_MASTER_OPERATOR_TOAST_BODY,
    opts: { cwd: opts.cwd, stdio: opts.stdio, windowsHide: opts.windowsHide, timeout: opts.timeout, shell: opts.shell } });
  return { status: 0, pid: 0, output: [], stdout: null, stderr: null, signal: null };
};
process.on("exit", () => log({ ev: "exit", modules: Object.keys(require.cache), counts }));
