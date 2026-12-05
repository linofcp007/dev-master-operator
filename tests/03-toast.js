// The notifier (lib/toast.js): per platform, the command it starts — absolute, no shell, the text never in a script or a command line.
"use strict";

const fs = require("fs");
const path = require("path");
const H = require("./harness.js");
const { ok, eq, skip } = H;
const TS = require("../lib/toast.js");

const WIN_ENV = { SystemRoot: "C:\\Windows", PATH: "C:\\Windows\\System32" };
const TITLE = "dev-spec", BODY = "dev-spec autopilot: the run ended — 'quoted' \"double\" $env:USERNAME `tick` ; & | < > %PATH%";

H.main(() => {
  // ---- Windows -----------------------------------------------------------------------------------------------------------------
  {
    const c = TS.toastCommand(TITLE, BODY, { platform: "win32", env: WIN_ENV });
    eq(c.file, "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe", "win32: Windows PowerShell by its full path under %SystemRoot% (never a bare name looked up in the project)");
    eq(c.args, ["-NoProfile", "-NonInteractive", "-Command", TS.PS_SCRIPT], "win32: -NoProfile -NonInteractive -Command <the constant script> — no -ExecutionPolicy, no -File, no -EncodedCommand");
    ok(c.env[TS.ENV_TITLE] === TITLE && c.env[TS.ENV_BODY] === TS.clean(BODY), "win32: the title and the body reach the script in the child's environment only");
    ok(!c.args.join(" ").includes("the run ended") && !TS.PS_SCRIPT.includes("dev-spec autopilot"), "win32: the text is on no command line and in no script");
    const other = TS.toastCommand("t", "a completely different body", { platform: "win32", env: WIN_ENV });
    ok(other.args[3] === c.args[3], "win32: the script is a constant — the same for any text");
    ok(!TS.PS_SCRIPT.includes('"') && !/Bypass|ExecutionPolicy|EncodedCommand/i.test(TS.PS_SCRIPT), "win32: the script holds no double quote (the command line carries it as is) and overrides no policy");
    ok(/CreateTextNode\(\$env:DEV_MASTER_OPERATOR_TOAST_TITLE\)/.test(TS.PS_SCRIPT) && /CreateTextNode\(\$env:DEV_MASTER_OPERATOR_TOAST_BODY\)/.test(TS.PS_SCRIPT),
      "win32: the text enters the toast's XML through CreateTextNode (escaped by the DOM — no markup from it)");
    ok(c.env.SystemRoot === "C:\\Windows" && c.env.PATH === WIN_ENV.PATH, "win32: the child keeps the hook's environment (PowerShell needs SystemRoot)");
  }
  for (const [label, env] of [["a network SystemRoot", { SystemRoot: "\\\\host\\share\\Windows" }], ["a relative SystemRoot", { SystemRoot: "Windows" }],
    ["a SystemRoot climbing out with ..", { SystemRoot: "C:\\Windows\\..\\Temp" }], ["no SystemRoot nor windir", {}]]) {
    const c = TS.toastCommand(TITLE, BODY, { platform: "win32", env });
    ok(c.file.startsWith("C:\\Windows\\System32\\"), `win32: ${label} → C:\\Windows (never a share, a relative folder or a climb) — got ${c.file}`);
  }
  {
    const c = TS.toastCommand(TITLE, BODY, { platform: "win32", env: { windir: "D:\\WINNT" } });
    ok(c.file.startsWith("D:\\WINNT\\System32\\"), "win32: %windir% when %SystemRoot% is unset");
  }
  // ---- macOS -------------------------------------------------------------------------------------------------------------------
  {
    const c = TS.toastCommand(TITLE, BODY, { platform: "darwin", env: { PATH: "/usr/bin" } });
    eq(c.file, "/usr/bin/osascript", "darwin: /usr/bin/osascript by its full path");
    eq(c.args, ["-e", "on run argv", "-e", "display notification (item 2 of argv) with title (item 1 of argv)", "-e", "end run", TITLE, TS.clean(BODY)],
      "darwin: a constant script (on run argv); the title and the body are its arguments, never its source");
  }
  {
    // the text a notifier gets is cleaned first, whichever way it travels (win32's environment, darwin's arguments)
    const w = TS.toastCommand("dev-spec\r\n", "line one\nline two\u0007  end ", { platform: "win32", env: WIN_ENV });
    const d = TS.toastCommand("dev-spec\r\n", "line one\nline two\u0007  end ", { platform: "darwin", env: {} });
    eq([w.env[TS.ENV_TITLE], w.env[TS.ENV_BODY], ...d.args.slice(-2)], ["dev-spec", "line one line two end", "dev-spec", "line one line two end"],
      "the title and the body are cleaned before any notifier gets them (no line break, no control character, one space)");
  }
  // ---- Linux and the other POSIX systems ---------------------------------------------------------------------------------------
  if (process.platform === "win32") {
    skip("linux: notify-send from an absolute PATH entry, with -- before the text", "no executable bit on Windows files");
    skip("linux: a relative PATH entry is never searched", "no executable bit on Windows files");
  } else {
    const dir = H.tmpDir("bin-");
    const abs = path.join(dir, "abs");
    fs.mkdirSync(abs);
    fs.writeFileSync(path.join(abs, "notify-send"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
    const c = TS.toastCommand(TITLE, BODY, { platform: "linux", env: { PATH: ["/nonexistent", abs].join(path.delimiter) } });
    eq(c && { file: c.file, args: c.args }, { file: path.join(abs, "notify-send"), args: ["--", TITLE, TS.clean(BODY)] }, "linux: notify-send from the first absolute PATH entry holding it, -- before the text");
    const rel = path.join(dir, "rel");
    fs.mkdirSync(rel);
    fs.writeFileSync(path.join(rel, "notify-send"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
    const prev = process.cwd();
    process.chdir(dir);
    try {
      eq(TS.toastCommand(TITLE, BODY, { platform: "linux", env: { PATH: ["rel", "."].join(path.delimiter) } }), null, "linux: a relative PATH entry (rel, .) is never searched — it names a folder of the project");
    } finally { process.chdir(prev); }
    fs.writeFileSync(path.join(rel, "plain"), "x", { mode: 0o644 });
    eq(TS.onPath("plain", { PATH: rel }), null, "linux: a file without an executable bit is no notifier");
  }
  eq(TS.toastCommand(TITLE, BODY, { platform: "linux", env: { PATH: "" } }), null, "linux: no notify-send on PATH → no notifier (no toast)");
  // ---- the text ------------------------------------------------------------------------------------------------------------------
  eq(TS.clean("a\r\nb\tc\u0000d\u001be\u007ff\u0085g   h "), "a b c d e f g h", "clean: control characters (C0, DEL, C1, line breaks) become one space; runs of white space one");
  eq(TS.clean("execução — ¿qué? ação"), "execução — ¿qué? ação", "clean: letters of any language are kept");
  eq(TS.clean(null), "", "clean: no text → an empty one");
  // ---- toast(): how the notifier is started -------------------------------------------------------------------------------------
  {
    const seen = [];
    const spawn = (file, args, opts) => { seen.push({ file, args, opts }); return { status: 0 }; };
    const r = TS.toast(TITLE, BODY, { platform: "win32", env: WIN_ENV, spawn });
    ok(r === true && seen.length === 1, "toast: one notifier started, true when it exits 0");
    const o = seen[0].opts;
    eq({ cwd: o.cwd, stdio: o.stdio, windowsHide: o.windowsHide, timeout: o.timeout, shell: o.shell },
      { cwd: path.join(H.ROOT, "lib"), stdio: "ignore", windowsHide: true, timeout: TS.TIMEOUT_MS, shell: undefined },
      "toast: no shell, no window, no stdio, a timeout under the hook's 10 s, the plugin's own folder as the working folder (never the project's)");
    ok(TS.TIMEOUT_MS > 0 && TS.TIMEOUT_MS < 10000, "toast: its timeout is under the hook's own (10 s)");
  }
  {
    const spawn = () => ({ status: 1 });
    ok(TS.toast(TITLE, BODY, { platform: "win32", env: WIN_ENV, spawn }) === false, "toast: a notifier that exits non-zero → false");
    ok(TS.toast(TITLE, BODY, { platform: "win32", env: WIN_ENV, spawn: () => ({ error: new Error("ENOENT"), status: null }) }) === false, "toast: a notifier that can't start → false");
    ok(TS.toast(TITLE, BODY, { platform: "win32", env: WIN_ENV, spawn: () => { throw new Error("boom"); } }) === false, "toast: a spawn that throws → false, never a throw");
    let called = 0;
    ok(TS.toast(TITLE, BODY, { platform: "linux", env: { PATH: "" }, spawn: () => { called++; return { status: 0 }; } }) === false && called === 0, "toast: no notifier → false, nothing started");
  }
  {
    // a notifier that hangs: the real spawnSync, a child that sleeps 30 s, a 500 ms timeout — toast returns long before the child would end
    const t0 = Date.now();
    const r = TS.toast(TITLE, BODY, { platform: "linux", env: { PATH: "" } }); // (no notifier: false at once)
    const hang = require("child_process").spawnSync;
    const t1 = Date.now();
    const res = TS.toast(TITLE, BODY, {
      platform: "win32", env: WIN_ENV, timeout: 500,
      spawn: (file, args, opts) => hang(process.execPath, ["-e", "setTimeout(() => {}, 30000)"], { ...opts, env: process.env }),
    });
    ok(r === false && res === false && Date.now() - t1 < 15000 && t1 - t0 < 5000, `toast: a notifier that hangs is stopped at its timeout → false (${Date.now() - t1} ms)`);
  }
});
