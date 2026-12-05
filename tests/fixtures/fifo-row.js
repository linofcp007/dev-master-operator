"use strict";

// tests/01-hook.js's FIFO row, in a process of its own (a FIFO opened without O_NONBLOCK waits for a writer forever — the test kills
// this process at its timeout instead of hanging the file): argv = [dir, sid, regular-file]. The end notice's NAME holds a FIFO while
// the hook's lstat is told it holds the regular file (a swap after the lstat). Prints the toasts decide made, as JSON.
const fs = require("fs");
const path = require("path");
const H = require("../harness.js");
const { decide } = require("../../hooks/notify-hook.js");

const [dir, sid, regular] = process.argv.slice(2);
const notice = path.join(dir, H.flagName("autopilot-end", sid));
const lie = fs.lstatSync(regular);
const rec = H.recorder();
const { fs: F } = H.countingFs((name, args) => (name === "lstatSync" && args[0] === notice ? { value: lie } : undefined));
decide(H.payload(sid), { fs: F, tmpdir: dir, toast: rec.toast });
process.stdout.write(JSON.stringify(rec.calls));
