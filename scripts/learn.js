#!/usr/bin/env node
"use strict";

/**
 * dev-master-operator — /learn's data (1.5.0, zero-dependency). The user asked what their own corrections could teach every session: this
 * finds the corrections and keeps the rules they accept. The rules are proposed by the model (commands/learn.md) and accepted by the
 * user, one by one; what must not depend on a model's word is here. Each command prints ONE JSON document:
 *   node learn.js collect [--days N] [--page N]
 *     What the user TYPED in the last N days (30) in every Claude Code account of this machine, and reads like a correction → items
 *     [{ id, day, project, session, signals, text, before }], newest first. Nothing a tool, a hook, an agent or another session wrote;
 *     no pasted block; secrets hidden (redact) before anything is printed. Keeps an index of the ids (no text) for apply.
 *   node learn.js apply <file.json> [--write] [--lang en|pt|es]
 *     { accept: [{ text, from: [ids] }], decline: [{ text, from }] } → the accepted rules in a marked section of each account's CLAUDE.md.
 *     The count each rule carries is counted here from its ids, never taken from the file. Without --write: what would change.
 *   node learn.js list · remove <id> [--write]
 *
 * It reads the accounts' transcripts and writes three things: the accounts' CLAUDE.md (never through a link, a copy kept first), and in
 * ~/.dev-master-operator learn.json (the index, the declined rules) and backup/. Nothing leaves the machine. Node core only.
 */

const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const D = require(path.join(__dirname, "..", "lib", "data.js"));

const DAYS = 30, DAYS_MAX = 90;
const BUDGET_MS = 75000; // reading transcripts stops here (they can hold gigabytes) and says so
const CHUNK = 8 * 1024 * 1024, LINE_MAX = 2 * 1024 * 1024;
const TYPED_MAX = 20000, TEXT_MAX = 240, BEFORE_MAX = 110, PAGE_CHARS = 26000;
const RULE_MIN = 10, RULE_MAX = 240, RULES_MAX = 15, DECLINED_MAX = 100, BACKUPS = 10;
const MD_MAX = 1024 * 1024;
const INDEX_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const NL = 10;
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const sha = (s, n) => crypto.createHash("sha1").update(s).digest("hex").slice(0, n);
const fold = (s) => String(s).normalize("NFD").replace(/\p{M}+/gu, "").toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, " ").trim();
const cut = (s, n) => (s.length <= n ? s : s.slice(0, n - 1).replace(/[\uD800-\uDBFF]$/, "") + "…");
const home = () => os.homedir();
const ownDir = () => path.join(home(), ".dev-master-operator");
const lstat = (f) => { try { return fs.lstatSync(f); } catch { return null; } };
const real = (f) => { try { return fs.realpathSync.native(f); } catch { return path.resolve(f); } };

// ---- the accounts: Claude Code's config folders — ~/.claude, ~/.claude-<name> and the one this session runs in -------------------------
function accounts(env = process.env) {
  const dirs = [];
  try { for (const n of fs.readdirSync(home()).sort()) if (/^\.claude(?:-[\w.-]+)?$/.test(n)) dirs.push(path.join(home(), n)); } catch { /* no home */ }
  if (typeof env.CLAUDE_CONFIG_DIR === "string" && env.CLAUDE_CONFIG_DIR.trim()) dirs.push(path.resolve(env.CLAUDE_CONFIG_DIR.trim()));
  const seen = new Set(), out = [];
  for (const dir of dirs) {
    const key = real(dir);
    if (seen.has(key) || !lstat(key) || !lstat(key).isDirectory()) continue;
    if (!lstat(path.join(dir, "projects")) || !["settings.json", ".credentials.json", ".claude.json"].some((f) => lstat(path.join(dir, f)))) continue;
    seen.add(key);
    out.push({ name: path.basename(dir), dir });
  }
  return out;
}

// ---- secrets -----------------------------------------------------------------------------------------------------------------------
// What must never be repeated is hidden before anything is printed. It hides too much rather than too little: a rule needs none of it.
const HID = "[hidden]";
const RE_SECRETS = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  /\b[a-z][a-z0-9+.-]*:\/\/[^\s/@]*@[^\s]*/gi, // an address with a login in it
  /\b(?:sk|pk|rk|ghp|gho|ghu|ghs|ghr|glpat|npm|whsec|xox[a-z]|hf|pat|shp[a-z]{2})[-_][A-Za-z0-9_-]{8,}/g,
  /\b(?:bearer|basic)\s+[\w.~+/=-]{8,}/gi, /\bgithub_pat_\w{8,}/g, /\bA[KS]IA[A-Z0-9]{12,}/g, /\bAIza[\w-]{20,}/g, /\beyJ[\w-]{8,}(?:\.[\w-]+){0,2}/g,
  /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu, // an e-mail
];
const SECRET_WORD = "(?:pass(?:word|wd|phrase|code)?s?|pwd|senhas?|palavras?[- ]passe|contrase(?:n|\u00f1)as?|clave|tokens?|secrets?|segredos?|secretos?|api[- _]?keys?|key|chaves?|pin|credenciais|credentials?|credenciales)";
const NAME_WORD = "(?:login|user(?:name)?|utilizador|usuario|usu\u00e1rio)"; // these only before a sign: "user: ana"
// "password: x" · "a senha é x" · "token x1y2" — the value goes, whatever it looks like after a sign or a verb, else when it is no plain word
const RE_SIGNED = new RegExp("(?<![\\p{L}\\p{N}])(" + NAME_WORD + ")(\\s*[:=]+\\s*)([^\\s]+)", "giu");
const RE_SAID = new RegExp("(?<![\\p{L}\\p{N}])(" + SECRET_WORD + ")(\\s*(?:[:=]+>?|->|\u2192)\\s*|\\s+(?:is|are|\u00e9|e|es|son|s\u00e3o|era|foi|was)(?:\\s*:)?\\s+)(\"[^\"\\n]*\"|'[^'\\n]*'|`[^`\\n]*`|[^\\s]+)", "giu");
const RE_NEXT = new RegExp("(?<![\\p{L}\\p{N}])(" + SECRET_WORD + ")(\\s+)([^\\s]*[\\d!#$%&*+=?@^_~][^\\s]*)", "giu");
function redact(text) {
  let s = String(text);
  for (const re of RE_SECRETS) s = s.replace(re, HID);
  s = s.replace(RE_SAID, (_, w, sep) => w + sep + HID).replace(RE_SIGNED, (_, w, sep) => w + sep + HID).replace(RE_NEXT, (_, w, sp) => w + sp + HID);
  s = s.replace(/(https?:\/\/[^\s?#]+)[?#][^\s]*/gi, "$1"); // an address keeps its path, not what follows it
  s = s.replace(/[A-Za-z0-9_+/=-]{20,}/g, (w) => (/\d/.test(w) && /[A-Za-z]/.test(w) ? HID : w)); // a long mixed run: a key, a hash
  return s.replace(/\+?\d(?:[\s.-]?\d){8,}/g, HID); // a phone, a card, a tax or a bank number
}

// ---- what the user typed ---------------------------------------------------------------------------------------------------------------
// A transcript line's text → what the user wrote themselves: the blocks a program put around it (<system-reminder>, <pasted_content …>,
// <ide_selection>: any tag whose name has a - or a _), code and quotes are taken out.
function typed(text) {
  let s = String(text).slice(0, TYPED_MAX);
  s = s.replace(/<([a-z]+(?:[-_][a-z0-9]+)+)\b[^>]*>[\s\S]*?<\/\1>/gi, " ").replace(/<[a-z]+(?:[-_][a-z0-9]+)+\b[\s\S]*$/i, " ");
  s = s.replace(/```[\s\S]*?(?:```|$)/g, " ").replace(/^\s*>.*$/gm, " ");
  return s.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, " ").replace(/\s+/g, " ").trim();
}
const RE_STOPPED = /^\[Request interrupted by user/;
const REFUSED = "The user doesn't want to proceed with this tool use.";
const textOf = (c) => (typeof c === "string" ? c : Array.isArray(c) ? c.filter((x) => isObj(x) && x.type === "text" && typeof x.text === "string").map((x) => x.text).join("\n") : "");
// One transcript record → { text, stopped, refused } the user typed, or null (a tool's result, a hook, an agent, another session, a summary).
function human(j) {
  if (!isObj(j) || j.isSidechain || j.isMeta || j.isCompactSummary || j.isVisibleInTranscriptOnly) return null;
  if (j.type === "attachment") { // a message typed while Claude was working
    const a = j.attachment;
    return isObj(a) && a.type === "queued_command" && isObj(a.origin) && a.origin.kind === "human" && a.commandMode !== "task-notification" ? { text: textOf(a.prompt) } : null;
  }
  if (j.type !== "user" || !isObj(j.message)) return null;
  const c = j.message.content;
  if (Array.isArray(c) && c.some((x) => isObj(x) && x.type === "tool_result")) { // the reason given when refusing a tool call
    const r = c.find((x) => isObj(x) && x.type === "tool_result" && x.is_error === true);
    const t = r ? textOf(r.content) : "";
    const m = t.startsWith(REFUSED) ? /the user said:\s*\n?([\s\S]+)$/.exec(t) : null;
    return m ? { text: m[1], refused: true } : null;
  }
  if (j.origin !== undefined ? !(isObj(j.origin) && j.origin.kind === "human") : j.promptSource === "system") return null;
  const text = textOf(c);
  return RE_STOPPED.test(text.trim()) ? { text: "", stopped: true } : { text };
}

// What makes a message read like a correction (folded: no accents, lower case) — a net for the model to read, never a verdict.
const SIGNALS = {
  again: /\b(?:outra vez|de novo|novamente|mais uma vez|ja (?:te |lhe |vos )?(?:disse|dito|pedi|expliquei|falei|tinha)|voltaste a|continuas a|again|(?:i|i've) (?:already )?(?:told|asked|said)|as i said|otra vez|de nuevo|ya te (?:dije|pedi|lo))\b/,
  rule: /\b(?:sempre que|sempre|nunca|a partir de agora|daqui (?:para|pra) (?:a )?frente|daqui em diante|de futuro|lembra-te|from now on|always|never|remember to|siempre|a partir de ahora|de ahora en adelante|recuerda)\b/,
  wrong: /\b(?:nao era (?:isso|isto|para)|nao e (?:isso|isto|assim)|nao foi (?:isso|isto|o que)|nao pedi|esta (?:errado|mal)|errado|errada|enganaste|esqueceste|that's not|that is not|not what i|i didn't ask|wrong|you forgot|no es (?:eso|asi)|no era (?:eso|asi)|no (?:te )?pedi|esta mal|te olvidaste)\b/,
  stop: /\b(?:nao quero|nao (?:facas|uses|mexas|cries|apagues|mudes|ponhas|escrevas|abras|me)|para de|deixa de|don't|do not|stop \w+ing|no quiero|no (?:hagas|uses|toques|crees|borres|cambies|pongas)|deja de)\b/,
  prefer: /\b(?:prefiro|preferia|em vez de|devias?(?: ter)?|era melhor|i prefer|i'd rather|instead of|you should(?:n't)? have|rather than|prefiero|en vez de|en lugar de|deberias)\b/,
  unclear: /\b(?:nao (?:percebo|percebi|entendo|entendi)|(?:mais|linguagem) simples|em portugues|i don't (?:understand|get)|simpler|plain (?:words|language|english)|no (?:entiendo|entendi)|mas (?:simple|sencillo))\b/,
};
const signalsOf = (text) => { const f = fold(text); return Object.keys(SIGNALS).filter((k) => SIGNALS[k].test(f)); };

// The lines of a transcript, as buffers, read in pieces (a file can be larger than a string may be).
function* linesOf(file, deadline) {
  const fd = fs.openSync(file, "r");
  try {
    const buf = Buffer.allocUnsafe(CHUNK);
    let rest = [], size = 0;
    const whole = (last) => { const l = rest.length ? Buffer.concat([...rest, last]) : last; const big = size + last.length > LINE_MAX; rest = []; size = 0; return big ? null : l; };
    for (;;) {
      if (Date.now() > deadline) return void (yield "deadline");
      const n = fs.readSync(fd, buf, 0, CHUNK, null);
      if (!n) break;
      const d = buf.subarray(0, n);
      let s = 0;
      for (let i; (i = d.indexOf(NL, s)) >= 0; s = i + 1) { const l = whole(d.subarray(s, i)); if (l) yield l; }
      size += n - s;
      if (size <= LINE_MAX) rest.push(Buffer.from(d.subarray(s)));
    }
    if (size && size <= LINE_MAX) yield Buffer.concat(rest);
  } finally { fs.closeSync(fd); }
}

function transcripts(list, since) {
  const files = [], seen = new Set();
  for (const a of list) {
    const root = real(path.join(a.dir, "projects")); // accounts can share one folder
    if (seen.has(root)) continue;
    seen.add(root);
    let dirs = [];
    try { dirs = fs.readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()); } catch { /* unreadable */ }
    for (const d of dirs) {
      let names = [];
      try { names = fs.readdirSync(path.join(root, d.name)).filter((n) => n.endsWith(".jsonl")); } catch { /* unreadable */ }
      for (const n of names) {
        const file = path.join(root, d.name, n), st = lstat(file);
        if (st && st.isFile() && st.mtimeMs >= since) files.push({ file, at: st.mtimeMs });
      }
    }
  }
  return files.sort((a, b) => b.at - a.at);
}

// → { items, messages, sessions, files, left (files not read in time) }
function collect(o = {}) {
  const now = o.now || Date.now();
  const since = now - o.days * 864e5;
  const deadline = Date.now() + (o.budgetMs || BUDGET_MS);
  const files = transcripts(o.accounts, since);
  const byKey = new Map(), sessions = new Set();
  let read = 0, messages = 0;
  for (const { file } of files) {
    let said = null, stopped = false, late = false; // said: Claude's last words, kept as the raw line until they are needed
    try {
      for (const l of linesOf(file, deadline)) {
        if (l === "deadline") { late = true; break; }
        if (l.includes('"type":"assistant"')) { if (l.length < 200000 && l.includes('"type":"text"')) said = l; continue; }
        const tool = l.includes('"tool_use_id"');
        if (!(tool ? l.includes("the user said:") : l.includes('"type":"user"') || l.includes('"queued_command"'))) continue;
        let j;
        try { j = JSON.parse(l.toString("utf8")); } catch { continue; }
        const h = human(j);
        if (!h) continue;
        if (h.stopped) { stopped = true; continue; }
        const at = Date.parse(j.timestamp);
        const text = typed(h.text);
        const afterStop = stopped;
        stopped = false;
        if (!text || text.startsWith("/") || !(at >= since) || at > now + 864e5) continue;
        const session = sha(String(j.sessionId || path.basename(file)), 6);
        const key = sha(j.timestamp + "\n" + text, 8); // a resumed or forked session holds the same message again: one message
        if (byKey.has(key)) continue;
        messages++; sessions.add(session);
        const signals = [...signalsOf(text), ...(afterStop ? ["after-stop"] : []), ...(h.refused ? ["refused"] : [])];
        const item = { id: "m" + key, day: new Date(at).toISOString().slice(0, 10), at, project: typeof j.cwd === "string" ? path.win32.basename(j.cwd) : "", session, signals };
        if (signals.length) {
          let before = "";
          try { before = said ? typed(textOf(JSON.parse(said.toString("utf8")).message.content)) : ""; } catch { /* no words */ }
          Object.assign(item, { text: cut(redact(text), TEXT_MAX), before: before ? "…" + redact(before).slice(-BEFORE_MAX) : "" });
        }
        byKey.set(key, item);
      }
    } catch { /* a file that went away */ }
    if (late) break;
    read++;
  }
  const items = [...byKey.values()].filter((x) => x.signals.length).sort((a, b) => b.at - a.at);
  return { items, messages, sessions: sessions.size, files: files.length, left: files.length - read };
}

// ---- this plugin's own file -----------------------------------------------------------------------------------------------------------
function readState() {
  try {
    const f = path.join(ownDir(), "learn.json");
    const st = fs.lstatSync(f);
    const j = st.isFile() && st.size < 8 * 1024 * 1024 ? JSON.parse(fs.readFileSync(f, "utf8")) : null;
    if (isObj(j) && j.version === 1) return { version: 1, last: isObj(j.last) && isObj(j.last.items) ? j.last : null, declined: Array.isArray(j.declined) ? j.declined.filter((x) => isObj(x) && typeof x.text === "string") : [] };
  } catch { /* none yet */ }
  return { version: 1, last: null, declined: [] };
}
function replaceFile(file, text, mode) {
  const tmp = `${file}.${process.pid}-${crypto.randomBytes(6).toString("hex")}.tmp`;
  try {
    fs.writeFileSync(tmp, text, { flag: "wx", mode: mode === undefined ? 0o600 : mode });
    D.renameOver(tmp, file);
  } catch (e) { try { fs.unlinkSync(tmp); } catch { /* gone */ } throw e; }
}
function ownFolder(...sub) {
  const dir = path.join(ownDir(), ...sub);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  for (const d of [ownDir(), dir]) if (!fs.lstatSync(d).isDirectory()) throw new Error(d + " is not a folder");
  return dir;
}
const writeState = (s) => { ownFolder(); replaceFile(path.join(ownDir(), "learn.json"), JSON.stringify(s) + "\n"); };

// ---- the section of a CLAUDE.md ----------------------------------------------------------------------------------------------------------
const [OPEN, CLOSE] = [["learn:start", " — /learn (dev-master-operator); one line per rule, each accepted by you"], ["learn:end", ""]].map(([m, t]) => "<" + "!-- " + m + t + " --" + ">");
const RE_OPEN = new RegExp("<" + "!-{2} learn:start\\b[^\\n]*?-{2}" + ">", "g"), RE_CLOSE = new RegExp("<" + "!-{2} learn:end\\b[^\\n]*?-{2}" + ">", "g");
const HEADING = { en: "What my corrections taught", pt: "O que as minhas correções ensinaram", es: "Lo que enseñaron mis correcciones" };
const RE_RULE = /^- (.+?)(?: _\((\d{4}-\d{2}-\d{2}) · (\d+)×\)_)?\s*$/;
const ruleId = (text) => "r" + sha(fold(text).replace(/[.!]+$/, ""), 6);
const lineOf = (r) => `- ${r.text}` + (r.day ? ` _(${r.day} · ${r.times}×)_` : "");

// An account's CLAUDE.md → { file, text (null: none yet), eol, rules, from, to } | { file, why }
function readMd(a) {
  const file = path.join(a.dir, "CLAUDE.md"), st = lstat(file);
  if (!st) return { file, text: null, eol: "\n", rules: [] };
  if (!st.isFile()) return { file, why: "link" };
  if (st.size > MD_MAX) return { file, why: "too-big" };
  let text;
  try { text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(fs.readFileSync(file)); } catch { return { file, why: "not-utf8" }; }
  const o = [...text.matchAll(RE_OPEN)], c = [...text.matchAll(RE_CLOSE)];
  const eol = /\r\n/.test(text) ? "\r\n" : "\n";
  const base = { file, text, eol, mode: st.mode & 0o777, rules: [] };
  if (!o.length && !c.length) return base;
  if (o.length !== 1 || c.length !== 1 || c[0].index < o[0].index) return { file, why: "broken-section" };
  const from = o[0].index, to = c[0].index + c[0][0].length;
  const rules = text.slice(from, to).split(/\r?\n/).map((l) => RE_RULE.exec(l)).filter(Boolean).map((m) => ({ id: ruleId(m[1]), text: m[1], day: m[2] || null, times: m[3] ? +m[3] : null }));
  return { ...base, from, to, rules };
}
// The file with its section holding `add` too, and without `drop` — every other byte as it was, the user's own lines of the section included.
function mdWith(md, { add = [], drop = null, lang }) {
  const { eol } = md;
  if (md.from === undefined) {
    const t = md.text || "";
    const gap = !t ? "" : /\n\s*\n$/.test(t) ? "" : t.endsWith("\n") ? eol : eol + eol;
    return t + gap + [OPEN, "## " + (HEADING[lang] || HEADING.en), "", ...add.map(lineOf), CLOSE].join(eol) + eol;
  }
  let lines = md.text.slice(md.from, md.to).split(/\r?\n/);
  if (drop) lines = lines.filter((l) => { const m = RE_RULE.exec(l); return !m || ruleId(m[1]) !== drop; });
  if (drop && !lines.some((l) => RE_RULE.test(l))) { // its last rule: the section goes with it
    const before = md.text.slice(0, md.from).replace(/(?:\r?\n)+$/, ""), after = md.text.slice(md.to).replace(/^(?:\r?\n)+/, "");
    return before + (before ? eol : "") + (after ? (before ? eol : "") + after : "");
  }
  lines.splice(lines.length - 1, 0, ...add.map(lineOf));
  return md.text.slice(0, md.from) + lines.join(eol) + md.text.slice(md.to);
}
const stamp = (now) => new Date(now).toISOString().replace(/\D/g, "").slice(0, 17);
// Write it: a copy of the old one first; refused when the file changed since it was read. → null | why
function writeMd(a, md, text, now) {
  try {
    if (md.text !== null) {
      if (!lstat(md.file) || !lstat(md.file).isFile() || fs.readFileSync(md.file, "utf8") !== md.text) return "changed-meanwhile";
      const dir = ownFolder("backup"), mine = (n) => n.startsWith(a.name + "@") && n.endsWith(".md");
      fs.writeFileSync(path.join(dir, `${a.name}@${stamp(now)}.md`), md.text, { flag: "wx", mode: 0o600 });
      for (const old of fs.readdirSync(dir).filter(mine).sort().slice(0, -BACKUPS)) fs.unlinkSync(path.join(dir, old));
    } else if (lstat(md.file)) return "changed-meanwhile";
    replaceFile(md.file, text, md.mode);
    return null;
  } catch (e) { return (e && e.code) || "write-failed"; }
}

// ---- a rule --------------------------------------------------------------------------------------------------------------------------------
// What a rule about asking, permission, publishing, deleting or secrets says is the user's to weigh twice: `careful`, never a refusal.
const RE_CAREFUL = /\b(?:aprov\w*|approv\w*|aprueb\w*|permiss\w*|permis\w*|autoriz\w*|authori\w*|confirm\w*|pergunt\w*|pregunt\w*|ask\w*|push|merge|deploy\w*|publi\w*|apag\w*|delet\w*|borr\w*|elimin\w*|remov\w*|segur\w*|secur\w*|hook\w*|guard\w*|testes?|tests?|pruebas?|sudo|force|commit\w*|envi\w*|send\w*)\b/;
function ruleProblem(text) {
  if (typeof text !== "string" || text !== text.trim() || text.length < RULE_MIN || text.length > RULE_MAX) return "length";
  if (/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069]/.test(text)) return "characters";
  if (/</.test(text) || /^(?:[#>|*+-]|\d+[.)])\s?/.test(text) || /]\(|:\/\//.test(text) || /_\(.*×\)_/.test(text)) return "markdown";
  if (/(?:^|[^\p{L}\p{N}])@\S/u.test(text)) return "import"; // `@path` in a CLAUDE.md loads that file
  return redact(text) !== text ? "secret" : null;
}
// The ids behind a rule, against the last collect → { times, sessions } | { why }
function evidence(from, last) {
  if (!Array.isArray(from) || !from.length || from.length > 200) return { why: "no-evidence" };
  const found = [...new Set(from)].map((id) => (typeof id === "string" && Object.prototype.hasOwnProperty.call(last.items, id) ? last.items[id] : null));
  if (found.some((x) => !Array.isArray(x))) return { why: "unknown-id" };
  const sessions = new Set(found.map((x) => x[0])).size;
  if (sessions < 2 && !found.some((x) => x[1] === 1)) return { why: "said-once" }; // once is enough only for what was said as a rule
  return { times: found.length, sessions };
}

// ---- the commands ----------------------------------------------------------------------------------------------------------------------------
const view = (list) => list.map((a) => { const md = readMd(a); return { account: a.name, file: md.file, exists: md.why ? true : md.text !== null, ...(md.why ? { why: md.why } : { rules: md.rules.length }) }; });
function learned(list) {
  const by = new Map();
  for (const a of list) for (const r of readMd(a).rules || []) { const x = by.get(r.id) || { ...r, accounts: [] }; x.accounts.push(a.name); by.set(r.id, x); }
  return [...by.values()];
}

function cmdCollect(o) {
  const list = accounts();
  if (!list.length) return { ok: false, code: "no-accounts" };
  const r = collect({ accounts: list, days: o.days });
  const state = readState();
  writeState({ ...state, last: { at: new Date().toISOString(), days: o.days, items: Object.fromEntries(r.items.map((x) => [x.id, [x.session, x.signals.includes("rule") ? 1 : 0]])) } });
  const pages = [[]];
  let size = 0;
  for (const { at, ...x } of r.items) {
    const n = JSON.stringify(x).length + 2;
    if (size + n > PAGE_CHARS && pages[pages.length - 1].length) { pages.push([]); size = 0; }
    pages[pages.length - 1].push(x);
    size += n;
  }
  return { ok: true, days: o.days, accounts: view(list), messages: r.messages, sessions: r.sessions, corrections: r.items.length, page: o.page, pages: pages.length,
    ...(r.left ? { filesNotRead: r.left } : {}), learned: learned(list).map((x) => x.text), declined: state.declined.map((x) => x.text), items: pages[o.page - 1] || [] };
}
function cmdApply(o) {
  let doc;
  try { const st = fs.statSync(o.file); if (st.isFile() && st.size <= 65536) doc = JSON.parse(fs.readFileSync(o.file, "utf8").replace(new RegExp("^" + String.fromCharCode(0xfeff)), "")); } catch { /* said below */ }
  const accept = isObj(doc) ? doc.accept || [] : null, decline = isObj(doc) ? doc.decline || [] : null;
  if (!Array.isArray(accept) || !Array.isArray(decline) || !(accept.length + decline.length) || ![...accept, ...decline].every((r) => isObj(r) && typeof r.text === "string")) return { ok: false, code: "bad-file" };
  const state = readState(), now = Date.now();
  if (!state.last || !(now - Date.parse(state.last.at) < INDEX_MAX_AGE_MS)) return { ok: false, code: "collect-first" };
  const day = new Date(now).toISOString().slice(0, 10);
  const rules = accept.map((r) => {
    const why = ruleProblem(r.text), e = why ? { why } : evidence(r.from, state.last);
    return { id: ruleId(r.text), text: r.text, ...(e.why ? { why: e.why } : { day, times: e.times, sessions: e.sessions, ...(RE_CAREFUL.test(fold(r.text)) ? { careful: true } : {}) }) };
  });
  if (rules.some((r) => r.why)) return { ok: false, code: "bad-rule", rules };
  const list = accounts();
  if (!list.length) return { ok: false, code: "no-accounts" };
  const files = accept.length ? list.map((a) => {
    const md = readMd(a);
    if (md.why) return { account: a.name, file: md.file, state: "refused", why: md.why };
    const have = new Set(md.rules.map((r) => r.id));
    const add = rules.filter((r, i) => !have.has(r.id) && rules.findIndex((x) => x.id === r.id) === i);
    if (!add.length) return { account: a.name, file: md.file, state: "already" };
    if (md.rules.length + add.length > RULES_MAX) return { account: a.name, file: md.file, state: "refused", why: "too-many", rules: md.rules.length, max: RULES_MAX };
    const res = { account: a.name, file: md.file, adds: add.map(lineOf), ...(md.text === null ? { creates: true } : {}) };
    if (!o.write) return { ...res, state: "would-write" };
    const why = writeMd(a, md, mdWith(md, { add, lang: o.lang }), now);
    return why ? { ...res, state: "refused", why } : { ...res, state: "written" };
  }) : [];
  if (o.write) {
    const yes = new Set(rules.map((r) => r.id)), no = decline.map((r) => ({ id: ruleId(r.text), text: cut(redact(typed(r.text)), RULE_MAX), day }));
    const kept = state.declined.filter((x) => !yes.has(x.id) && !no.some((n) => n.id === x.id));
    writeState({ ...state, declined: [...kept, ...no.filter((n) => !yes.has(n.id))].slice(-DECLINED_MAX) });
  }
  return { ok: !files.some((f) => f.state === "refused"), wrote: !!o.write, rules, files, ...(decline.length ? { declined: decline.length } : {}) };
}
function cmdList() {
  const list = accounts();
  return { ok: true, accounts: view(list), rules: learned(list), declined: readState().declined.map((x) => ({ text: x.text, day: x.day })), max: RULES_MAX };
}
function cmdRemove(o) {
  const files = [];
  for (const a of accounts()) {
    const md = readMd(a);
    if (md.why || !md.rules.some((r) => r.id === o.id)) continue;
    const res = { account: a.name, file: md.file, removes: md.rules.filter((r) => r.id === o.id).map((r) => r.text) };
    const why = o.write ? writeMd(a, md, mdWith(md, { drop: o.id }), Date.now()) : null;
    files.push({ ...res, state: why ? "refused" : o.write ? "written" : "would-write", ...(why ? { why } : {}) });
  }
  return files.length ? { ok: !files.some((f) => f.why), wrote: !!o.write, files } : { ok: false, code: "no-such-rule", rules: learned(accounts()).map((r) => ({ id: r.id, text: r.text })) };
}

const USAGE = "usage: node learn.js collect [--days 1-90] [--page N] | apply <file.json> [--write] [--lang en|pt|es] | list | remove <rule id> [--write]";
function parse(argv) {
  const [cmd, ...rest] = argv;
  const o = { cmd, days: DAYS, page: 1, write: false, lang: "en", pos: [] };
  const takes = { collect: ["--days", "--page"], apply: ["--write", "--lang"], list: [], remove: ["--write"] }[cmd];
  if (!takes) return null;
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (!a.startsWith("--")) { o.pos.push(a); continue; }
    if (!takes.includes(a)) return null;
    if (a === "--write") { o.write = true; continue; }
    const v = rest[++i];
    if (a === "--lang") { if (!/^(?:en|pt|es)(?:-\w+)?$/i.test(v || "")) return null; o.lang = v.slice(0, 2).toLowerCase(); continue; }
    if (!/^[1-9]\d{0,3}$/.test(v || "") || (a === "--days" && +v > DAYS_MAX)) return null;
    o[a.slice(2)] = +v;
  }
  if (o.pos.length !== (cmd === "apply" || cmd === "remove" ? 1 : 0)) return null;
  [o.file, o.id] = [o.pos[0], o.pos[0]];
  return o;
}
function main(argv) {
  const o = parse(argv);
  if (!o) { console.error(USAGE); return 2; }
  let r;
  try { r = { collect: cmdCollect, apply: cmdApply, list: cmdList, remove: cmdRemove }[o.cmd](o); } catch (e) { r = { ok: false, code: (e && e.code) || "error", error: String((e && e.message) || e).split("\n")[0] }; }
  const { items, ...head } = r;
  // one item per line: easier to read, and to cite
  console.log(items ? JSON.stringify(head, null, 1).replace(/\n}$/, ',\n "items": [\n') + items.map((x) => "  " + JSON.stringify(x)).join(",\n") + "\n ]\n}" : JSON.stringify(r, null, 1));
  return r.ok ? 0 : 1;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));
module.exports = { redact, typed, human, signalsOf, ruleProblem, ruleId, collect, accounts, DAYS, DAYS_MAX, RULES_MAX, main };
