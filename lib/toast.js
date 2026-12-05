"use strict";

/**
 * dev-master-operator — a desktop notification on THIS machine (zero-dependency: Node core only). The OS's own notifier, started by
 * its absolute path, never through a shell; the text never on a command line nor inside a script — so no quoting rule can turn it
 * into code. Nothing goes over the network: no service, no account, no module to install.
 *
 *   - win32: Windows PowerShell 5.1's WinRT toast (ToastNotificationManager, ToastText02 — no module, no .ps1 file, no
 *     -ExecutionPolicy override: an inline -Command is no script file, so the machine's policy is never touched). The script is a
 *     CONSTANT; the title and body reach it in the child's environment and enter the toast's XML through CreateTextNode (escaped by
 *     the XML DOM — no markup from the text). powershell.exe by its full path under %SystemRoot% (a drive path, else C:\Windows): a
 *     bare name would be looked up in the hook's working folder — the project — first.
 *   - darwin: /usr/bin/osascript, `on run argv` — the title and body are the script's arguments, never its source. Unmeasured.
 *   - linux (and the other POSIX systems): notify-send, found on PATH by its ABSOLUTE entries only (a relative entry — `.`, `bin` —
 *     names a folder of the project), with `--` before the text. None on PATH: no toast. Unmeasured.
 * toast() never throws and never waits longer than TIMEOUT_MS (the hook's own timeout is 10 s); a notifier that fails, is missing or
 * hangs is no toast — the caller goes on. OS settings (Focus Assist, Do Not Disturb, a notifier turned off) may still hide one.
 */

const fs = require("fs");
const path = require("path");
const childProcess = require("child_process");

const TIMEOUT_MS = 8000;
const ENV_TITLE = "DEV_MASTER_OPERATOR_TOAST_TITLE";
const ENV_BODY = "DEV_MASTER_OPERATOR_TOAST_BODY";

// The Windows toast — one line, a constant (no double quote: the command line carries it untouched). Its AppId is Windows
// PowerShell's own (registered by Windows), so the toast needs no shortcut or registration of ours.
const PS_SCRIPT = [
  "$ErrorActionPreference = 'Stop'",
  "[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] > $null",
  "[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] > $null",
  "$xml = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02)",
  "$t = $xml.GetElementsByTagName('text')",
  `$null = $t.Item(0).AppendChild($xml.CreateTextNode($env:${ENV_TITLE}))`,
  `$null = $t.Item(1).AppendChild($xml.CreateTextNode($env:${ENV_BODY}))`,
  String.raw`$appId = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe'`,
  "[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($appId).Show([Windows.UI.Notifications.ToastNotification]::new($xml))",
].join("; ");

// macOS: the text as arguments of a constant script.
const OSA_SCRIPT = ["on run argv", "display notification (item 2 of argv) with title (item 1 of argv)", "end run"];

// A text a notifier shows: control characters (C0, DEL, C1 — a line break too) become one space, runs of white space one space.
// (An XML document refuses most control characters, and an environment value holds no NUL.)
function clean(s) {
  return String(s == null ? "" : s).replace(/[\u0000-\u001f\u007f-\u009f]+/g, " ").replace(/\s+/g, " ").trim();
}

// %SystemRoot% when it is a local drive path (C:\Windows), else C:\Windows — never a network path (\\host\share: starting a
// program there opens an SMB connection) nor a relative one.
function windowsRoot(env) {
  const r = typeof env.SystemRoot === "string" && env.SystemRoot ? env.SystemRoot : env.windir;
  return typeof r === "string" && /^[A-Za-z]:[\\/]/.test(r) && !/[\\/]\.\.(?:[\\/]|$)/.test(r) ? r : "C:\\Windows";
}

// The first ABSOLUTE PATH entry holding an executable regular file `name` → its path, or null.
function onPath(name, env) {
  for (const dir of String(env.PATH || "").split(path.delimiter)) {
    if (!dir || !path.isAbsolute(dir)) continue;
    const file = path.join(dir, name);
    try {
      const st = fs.statSync(file);
      if (st.isFile() && (st.mode & 0o111) !== 0) return file;
    } catch { /* not there */ }
  }
  return null;
}

// The notifier for this platform → { file, args, env } — what toast() starts — or null (no notifier here).
// opts: { platform, env } (default: this process's).
function toastCommand(title, body, opts = {}) {
  const platform = opts.platform || process.platform;
  const env = opts.env || process.env;
  const t = clean(title), b = clean(body);
  if (platform === "win32") {
    const file = path.win32.join(windowsRoot(env), "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
    return { file, args: ["-NoProfile", "-NonInteractive", "-Command", PS_SCRIPT], env: { ...env, [ENV_TITLE]: t, [ENV_BODY]: b } };
  }
  if (platform === "darwin") {
    return { file: "/usr/bin/osascript", args: [...OSA_SCRIPT.flatMap((line) => ["-e", line]), t, b], env };
  }
  const notifier = onPath("notify-send", env);
  return notifier ? { file: notifier, args: ["--", t, b], env } : null;
}

// Show one notification → true (the notifier exited 0), false otherwise. Never throws. opts: toastCommand's, plus `spawn` (a
// spawnSync stand-in: the tests record the call) and `timeout` (ms).
function toast(title, body, opts = {}) {
  try {
    const c = toastCommand(title, body, opts);
    if (!c) return false;
    const spawn = opts.spawn || childProcess.spawnSync;
    // the notifier's working folder: this plugin's own (never the project's — a Windows program loads DLLs from its working folder)
    const r = spawn(c.file, c.args, { env: c.env, cwd: __dirname, stdio: "ignore", windowsHide: true, timeout: opts.timeout || TIMEOUT_MS });
    return !!r && r.status === 0; // a spawn error (no notifier, the timeout) leaves status null
  } catch {
    return false;
  }
}

module.exports = { toast, toastCommand, clean, windowsRoot, onPath, PS_SCRIPT, OSA_SCRIPT, ENV_TITLE, ENV_BODY, TIMEOUT_MS };
