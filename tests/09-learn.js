// /learn's script: what the user typed and nothing else, no secret printed, rules only with their evidence, and the accounts' CLAUDE.md
// changed in one marked section only. Every conversation here is invented; the home folder is the test's own.
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const H = require("./harness.js");
const { ok, eq, skip } = H;
const SCRIPT = path.join(H.ROOT, "scripts", "learn.js");
const L = require(SCRIPT);

const read = (f) => fs.readFileSync(f, "utf8");
const C = (n) => String.fromCharCode(n);

H.main(() => {
  // ---- the suite's own guard ----
  ok(path.basename(os.homedir()) === "no-home" && L.accounts().length === 0, "the home folder of a test is its own: no account of the user's is seen");

  const HOME = H.tmpDir("home");
  const run = (...args) => {
    const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8", env: { ...process.env, HOME, USERPROFILE: HOME }, timeout: 60000 });
    let j = null; try { j = JSON.parse(r.stdout); } catch { /* usage */ }
    return { code: r.status, j, out: r.stdout, err: r.stderr };
  };
  const account = (name) => { const d = path.join(HOME, name); fs.mkdirSync(path.join(d, "projects", "p1"), { recursive: true }); fs.writeFileSync(path.join(d, "settings.json"), "{}"); return d; };
  eq([run("collect").j, run("collect").code], [{ ok: false, code: "no-accounts" }, 1], "no account on this machine: said, exit 1");
  const A = account(".claude"), B = account(".claude-two");
  fs.mkdirSync(path.join(HOME, ".claude-server", "logs"), { recursive: true }); // another program's folder
  fs.writeFileSync(path.join(HOME, ".claude.json"), "{}");

  // ---- invented conversations ----
  const ago = (days, s) => new Date(Date.now() - days * 864e5 + (s || 0) * 1000).toISOString();
  let n = 0;
  const line = (o) => JSON.stringify({ parentUuid: null, isSidechain: false, cwd: "C:\\work\\shop", uuid: "u" + ++n, ...o });
  const says = (session, at, text, more) => line({ type: "user", sessionId: session, timestamp: at, message: { role: "user", content: typeof text === "string" ? [{ type: "text", text }] : text }, origin: { kind: "human" }, promptSource: "sdk", ...more });
  const claude = (session, at, text) => line({ type: "assistant", sessionId: session, timestamp: at, message: { role: "assistant", content: [{ type: "text", text }] } });
  const file = (dir, name, lines) => fs.writeFileSync(path.join(dir, "projects", "p1", name + ".jsonl"), lines.join("\n") + "\n");
  const again = says("s1", ago(2, 60), "Outra vez: nunca me fales em termos técnicos, ok?");
  file(A, "s1", [
    claude("s1", ago(2), "Refatorizei o middleware."), says("s1", ago(2, 5), "não percebo, explica em linguagem simples"), again,
    says("s1", ago(2, 90), "a password é hunter2 e nunca a mostres; o token sk-abcdefgh12345678 também"),
    line({ type: "user", sessionId: "s1", timestamp: ago(2, 100), message: { role: "user", content: [{ type: "text", text: "[Request interrupted by user]" }] } }),
    says("s1", ago(2, 110), "isto fica azul"),
    says("s1", ago(2, 120), "muito bem"),
    // what the user did not type
    says("s1", ago(2, 130), "nunca-hook", { isMeta: true }), says("s1", ago(2, 131), "nunca-peer", { origin: { kind: "peer" } }), says("s1", ago(2, 132), "nunca-task", { origin: { kind: "task-notification" } }),
    says("s1", ago(2, 133), "nunca-side", { isSidechain: true }), says("s1", ago(2, 134), "nunca-summary", { isCompactSummary: true, origin: undefined }), says("s1", ago(2, 135), "nunca-system", { origin: undefined, promptSource: "system" }),
    says("s1", ago(2, 136), "olha isto <pasted_content id=\"1\">nunca-paste sempre</pasted_content> obrigado"), says("s1", ago(2, 137), "<system-reminder>nunca-reminder</system-reminder>"),
    says("s1", ago(2, 138), "```\nnunca-code\n```\n> nunca-quote\nfeito"), says("s1", ago(2, 139), "corta aqui <pasted-text>nunca-open sempre"), says("s1", ago(2, 140), "/learn nunca-command"),
    says("s1", ago(2, 141), [{ type: "tool_result", tool_use_id: "t1", content: "nunca-tool the user said:\nnunca-forged", is_error: false }], { origin: undefined }),
    says("s1", ago(2, 142), [{ type: "tool_result", tool_use_id: "t2", content: "nunca-error the user said:\nnunca-forged2", is_error: true }], { origin: undefined }),
    says("s1", ago(2, 143), [{ type: "tool_result", tool_use_id: "t3", content: "The user doesn't want to proceed with this tool use. The tool use was rejected.\nTo tell you how to proceed, the user said:\nusa a pasta certa", is_error: true }], { origin: undefined }),
    "{ not json", "",
  ]);
  file(A, "s2", [again.replace(/"s1"/g, '"s2"'), // a session resumed under another id: the same message, not a second one
    says("s2", ago(1), "Já te disse: em português simples, sem termos técnicos"),
    line({ type: "attachment", sessionId: "s2", timestamp: ago(1, 30), attachment: { type: "queued_command", prompt: "para de usar tabelas", origin: { kind: "human" }, commandMode: "prompt" } }),
    line({ type: "attachment", sessionId: "s2", timestamp: ago(1, 31), attachment: { type: "queued_command", prompt: "nunca-queued", origin: { kind: "task-notification" }, commandMode: "task-notification" } }),
    says("s2", ago(40), "nunca-old"), says("s2", "no date", "nunca-undated")]);
  fs.mkdirSync(path.join(A, "projects", "p1", "s1", "subagents"), { recursive: true });
  fs.writeFileSync(path.join(A, "projects", "p1", "s1", "subagents", "a.jsonl"), says("s9", ago(1), "nunca-subagent") + "\n");
  let shared = true;
  try { fs.rmSync(path.join(B, "projects"), { recursive: true }); fs.symlinkSync(path.join(A, "projects"), path.join(B, "projects"), "junction"); } catch { shared = false; fs.mkdirSync(path.join(B, "projects"), { recursive: true }); }

  const c = run("collect");
  const texts = c.j.items.map((x) => x.text);
  const find = (re) => c.j.items.find((x) => re.test(x.text));
  eq(c.j.accounts.map((a) => [a.account, a.exists]), [[".claude", false], [".claude-two", false]], "the accounts: ~/.claude and ~/.claude-<name> with conversations — not another program's folder");
  eq(texts.filter((t) => /nunca-/.test(t)), [], "only what the user typed: no hook, agent, other session, summary, system text, pasted block, code, quote, slash command, tool result (one that quotes \"the user said\" included), subagent, or message out of the window");
  eq(texts.length, 6, "…and every correction that was typed, once each — a resumed session's copy and a shared projects folder count once" + (shared ? "" : " (no links here)"));
  ok(find(/usa a pasta certa/).signals.includes("refused") && find(/fica azul/).signals.includes("after-stop") && find(/tabelas/).signals.includes("stop") && !find(/muito bem/), "the reason given when refusing a tool, what follows an interruption and a message typed while Claude worked are found; a plain message is not");
  ok(!/hunter2|sk-abcdefgh|password/.test(c.out) && c.j.hidden === 1, "a message that speaks of a password is left out whole, and counted");
  ok(find(/não percebo/).before.includes("middleware") && find(/não percebo/).project === "shop", "each with the end of what Claude had said, and its project's folder name");
  const own = path.join(HOME, ".dev-master-operator", "learn.json");
  ok(!/simples|password|tabelas/.test(read(own)), "the index kept for apply holds ids only, no text");
  eq([run("collect", "--days", "0").code, run("collect", "--days", "91").code, run("collect", "--since", "x").code, run("apply").code, run("list", "x").code, run().code], [2, 2, 2, 2, 2, 2], "an option it does not have, a number out of bounds, a missing file: usage, exit 2");

  // ---- secrets ----
  const secret = ["password: abc", "a senha é Verao2026", "the password is correct-horse", "contraseña = x", "api key -> zzz", "token abc123", "PIN 4821", "user: ana", "ghp_" + "a1".repeat(18), "https://u:p@host/x", "ana@example.com",
    "912 345 678", "PT50 0002 0123 1234 5678 9015 4", "Bearer eyJhbGciOi.eyJzdWIiOi.abc", "chave AKIA" + "ABCDEFGH12345678", "a chave:\n\"q w\"", "f3a9" + "b1c2d3e4".repeat(4), "https://x.test/a?token=1"];
  const kept = ["O login é a primeira página", "usa a chave certa do dicionário", "responde sempre em português", "o ficheiro tests/09-learn.js", "o utilizador decide", "são 12 regras e 240 letras"];
  eq([secret.filter((s) => L.redact(s) === s), kept.filter((s) => L.redact(s) !== s)], [[], []], "secrets are hidden after a sign, after a verb and by their shape; ordinary sentences stay");
  ok(!/Verao|horse|abc123|4821|ana|912|0002|q w|eyJ|AKIA|u:p/.test(secret.map(L.redact).join(" ")) && L.redact(secret[1]) === "a senha é [hidden]", "…the value goes, not the word before it");

  // what nobody can list: a password in an everyday sentence. The message is left out, or the value is cut
  const said = [["nunca uses a password hunter2 no código", "hunter2"], ["a senha do wifi é lobomau", "lobomau"], ["a palavra-passe da conta é cavalo", "cavalo"], ["la contraseña nueva es gatoazul", "gatoazul"], ["my password's hunter", "hunter"],
    ["app password: abcd efgh ijkl", "ijkl"], ["usa {\"password\":\"hunter\"} sempre", "hunter"], ["dbPassword=hunter", "hunter"], ["PGPASSWORD=hunter psql", "hunter"], ["clientSecret: abc-x", "abc-x"], ["accessToken=abc.x", "abc.x"], ["minhaSenha = gato", "gato"],
    ["pw: hunter", "hunter"], ["a minha chave é abcdefghi", "abcdefghi"], ["o código de acesso é 4821", "4821"], ["credenciais: admin cavalo", "cavalo"], ["user ana pass cavaloazul", "cavaloazul"], ["pass: cavalo", "cavalo"], ["entra com admin e Xpto2024", "Xpto2024"],
    ["o número é 482113", "482113"], ["mysql -u root -pcavalo nunca", "cavalo"], ["https://x.test/reset/abcDEF123456", "abcDEF"],
    // "pass", the everyday word, and the codes nobody calls a password
    ...["a pass do wifi é lobomau", "muda a pass para lobomau", "a pass nova é lobomau", "as passes são lobomau e gato", "a passe da conta é lobomau", "põe pass lobomau no zip", "pass lobomau", "entra com pass lobomau", "la pass del wifi es lobomau", "the pass for admin is lobomau", "my pasword is lobomau", "login ana lobomau, nunca outro", "wifi pass lobomau"].map((t) => [t, "lobomau"]),
    ...["o cvv do cartão é 123", "seed phrase: horse 123", "a frase de recuperação é gato 123", "a combinação do cofre é 123"].map((t) => [t, "123"]), ...["o código do alarme é 4821", "el código de la puerta es 4821", "the alarm code is 4821", "o código que recebi é 4821"].map((t) => [t, "4821"])];
  const everyday = [...kept.filter((s) => !/chave/.test(s)), "os testes passam (tests pass) outra vez", "não gastes tokens à toa", "a palavra-chave e as palavras-chave do SEO", "desenha outra vez o ecrã", "a secretaria pediu isso", "faz como na US-1.AC-2, v1.64.0, 2026-12-24, 1280px", "all tests pass now, always run them", "always pass the file as an argument", "não passes à frente sem perguntar", "quero que o utilizador passe pelo menu primeiro", "do a second pass over the text", "o código está errado outra vez", "não mexas no código do portal do cliente", "o código do cartão de produto está mal", "the card code is wrong", "a combinação do tema claro está errada", "o erro com o status code 4040 aparece sempre"];
  eq([said.filter(([t, v]) => !L.speaksOfSecret(t) && L.redact(t).includes(v)).map(([t]) => t), everyday.filter((s) => L.speaksOfSecret(s) || L.redact(s) !== s)], [[], []], "a password said in an everyday sentence never comes out; sentences without one stay whole");
  {
    const X = path.join(HOME, "other"); fs.mkdirSync(path.join(X, "projects", "p1"), { recursive: true });
    const of = (...lines) => { file(X, "t", lines); return L.collect({ accounts: [{ name: "x", dir: X }], days: 30 }).items.map((x) => [x.text, x.before]); };
    const P = (id, t) => `<pasted_content id="${id}">${t}`;
    eq([of(claude("t", ago(1), "a password é cavalo"), says("t", ago(1, 1), "nunca uses isso")), of(says("t", ago(1), P(1, "log </pasted_content> nunca PASTE</pasted_content id=\"1\"> nunca meu"))),
      of(says("t", ago(1), [{ type: "text", text: "<system-reminder>always A</system-reminder>" }, { type: "text", text: "nunca meu" }, { type: "text", text: "<system-reminder>x</system-reminder> never B</system-reminder>" }]))],
    [[["nunca uses isso", ""]], [["nunca meu", ""]], [["nunca meu", ""]]], "Claude's words before it are left out for the same reason; a pasted or added block that holds its own closing mark is still not the user's");
    const M = 8 * 1024 * 1024, pad = (n) => line({ type: "progress", x: "y".repeat(n) }), last = claude("t", ago(1), "Vou usar tabelas."), fill = Array.from({ length: 9 }, () => pad(9e5)), used = fill.join("\n").length + 1;
    eq(of(...fill, pad(M - used - last.length - 400), last, pad(3e3), pad(9e5), says("t", ago(1, 1), "nunca uses tabelas")), [["nunca uses tabelas", "…Vou usar tabelas."]], "Claude's last words are kept whole when the file is read in several pieces");
  }

  // ---- a rule and its evidence ----
  const id = (re) => find(re).id;
  const simple = [id(/linguagem simples/), id(/Outra vez/), id(/Já te disse/)];
  const T1 = "Responde em linguagem simples, sem termos técnicos.", T2 = "Não uses tabelas nas respostas.";
  const doc = (d) => { const f = path.join(HOME, "rules.json"); fs.writeFileSync(f, typeof d === "string" ? d : JSON.stringify(d)); return f; };
  const why = (text, from) => { const r = run("apply", doc({ accept: [{ text, from }] })); return r.j.rules ? r.j.rules[0].why || null : r.j.code; };
  eq([why(T1, ["m00000000"]), why(T1, []), why(T1, ["constructor"]), why(T2, [id(/tabelas/)]), why(T1, [simple[0], simple[0]]), why(T1, simple), why("Nunca uses termos técnicos.", [id(/Outra vez/)])],
    ["unknown-id", "no-evidence", "unknown-id", "said-once", "said-once", null, null], "a rule needs messages that were really collected, from two conversations — or one said as a rule");
  const O = "<" + "!--";
  eq(["curta", "x".repeat(241), " espaço antes da regra", "Duas\nlinhas de regra aqui", O + " um comentário aqui", "# Um título em vez de regra", "- uma lista em vez de regra", "Lê sempre @C:/Users/x/notas.md primeiro", "@notas.md vale sempre aqui", "Vê [isto](http://x.test) antes de tudo",
    "Usa a password: abc123 no login", "Texto com " + C(0x202e) + " escondido aqui"].map((t) => why(t, simple)),
  ["length", "length", "length", "characters", "markdown", "markdown", "markdown", "import", "import", "markdown", "secret", "characters"], "a rule is one plain sentence: no markup, no `@file` that a CLAUDE.md would load, no hidden character, no secret");
  eq([run("apply", doc("{")).j.code, run("apply", doc({ accept: [] })).j.code, run("apply", doc({ accept: ["x"] })).j.code, run("apply", path.join(HOME, "nowhere.json")).j.code], Array(4).fill("bad-file"), "a file that is not the document it reads is refused");

  // ---- the accounts' CLAUDE.md ----
  const mdA = path.join(A, "CLAUDE.md"), mdB = path.join(B, "CLAUDE.md");
  const mine = "# As minhas regras\r\n\r\n- Uma regra minha.\r\n";
  fs.writeFileSync(mdA, mine);
  const both = { accept: [{ text: T1, from: simple, times: 99 }, { text: "Pergunta antes de publicar qualquer coisa.", from: simple }], decline: [{ text: T2, from: [id(/tabelas/)] }] };
  const dry = run("apply", doc(both), "--lang", "pt");
  ok(dry.code === 0 && dry.j.wrote === false && dry.j.files.every((f) => f.state === "would-write") && read(mdA) === mine && !H.exists(mdB) && run("list").j.declined.length === 0, "apply without --write changes nothing and says what it would");
  eq(dry.j.rules.map((r) => [r.times, r.sessions, !!r.careful]), [[3, 2, false], [3, 2, true]], "the count is made from the ids, never taken from the file; a rule about asking or publishing is marked careful");
  const w = run("apply", doc(both), "--write", "--lang", "pt");
  const a1 = read(mdA), b1 = read(mdB);
  ok(w.code === 0 && a1.startsWith(mine) && /\r\n## O que as minhas correções ensinaram\r\n\r\n- Responde em linguagem simples, sem termos técnicos\. _\(\d{4}-\d\d-\d\d · 3×\)_\r\n- Pergunta/.test(a1) && !/[^\r]\n/.test(a1) && b1.includes(T1) && !b1.includes("\r"),
    "--write: every account gets the rules in one marked section, the rest of the file byte for byte as it was, its line ends kept; a missing file is made");
  const kept1 = fs.readdirSync(path.join(HOME, ".dev-master-operator", "backup"));
  ok(kept1.length === 1 && kept1[0].startsWith(".claude@") && read(path.join(HOME, ".dev-master-operator", "backup", kept1[0])) === mine, "a copy of the old file is kept first");
  eq([run("list").j.rules.map((r) => [r.text, r.accounts.length]), run("list").j.declined.map((x) => x.text)], [[[T1, 2], ["Pergunta antes de publicar qualquer coisa.", 2]], [T2]], "list: the rules in force with their accounts, and what was declined");
  const c2 = run("collect");
  ok(c2.j.learned.includes(T1) && c2.j.declined.includes(T2), "the next collect says what is learned and what was declined, so neither is proposed again");
  eq(run("apply", doc({ accept: [{ text: "responde em linguagem simples, sem termos TÉCNICOS", from: simple }] }), "--write").j.files.map((f) => f.state), ["already", "already"], "the same rule in other capitals is not written twice");
  ok(run("apply", doc({ accept: [{ text: T2, from: [id(/tabelas/), simple[0]] }] }), "--write").code === 0 && run("list").j.declined.length === 0 && read(mdA).split("learn:start").length === 2, "a declined rule accepted later is no longer declined; still one section");

  // ---- removing ----
  fs.writeFileSync(mdA, read(mdA) + "\r\nMais uma linha minha.\r\n");
  const rules = run("list").j.rules;
  const rid = rules.find((r) => r.text === T2).id;
  ok(run("remove", rid).j.files.length === 2 && read(mdA).includes(T2) && run("remove", rid, "--write").code === 0 && !read(mdA).includes(T2) && read(mdA).includes(T1) && !read(mdB).includes(T2), "remove takes one rule out of every account, only with --write");
  for (const r of rules) if (r.id !== rid) run("remove", r.id, "--write");
  eq([read(mdA), read(mdB)], [mine + "\r\nMais uma linha minha.\r\n", ""], "the last rule takes the section with it: the user's file is as it would be without /learn");
  eq([run("remove", rid).j.code, run("remove", "x").code], ["no-such-rule", 1], "a rule that is not there");

  // ---- the user's own bytes ----
  const O2 = "<" + "!-- ", S2 = O2 + "learn:start --" + ">", E2 = O2 + "learn:end --" + ">";
  const inOut = (text) => { fs.writeFileSync(mdA, text); fs.writeFileSync(mdB, "b\n"); const put = run("apply", doc({ accept: [{ text: T1, from: simple }] }), "--write").j.files[0]; const mid = read(mdA); run("remove", L.ruleId(T1), "--write"); return [put.why || put.state, mid.startsWith(text), read(mdA) === text]; };
  const fenced = "# Notas\n\n```md\n" + S2 + "\n- exemplo da regra\n" + E2 + "\n```\n";
  eq(["# Eu\n\n- a\n", "# Eu\r\n\r\n\r\n\r\n", C(0xfeff) + "# Eu\r\n", "", fenced].map(inOut), Array(5).fill(["written", true, true]), "a rule put in and taken out leaves the same bytes: blank lines, line ends, a BOM, the marks shown inside a code block");
  const listed = "# Eu\n\n- ```sh\n  npm test\n  ```\n\n1. passo\n\n   ~~~\n   x\n   ~~~\n\n> ```\n> y\n> ```\n";
  eq([listed, listed + S2 + "\n## Eu\n\n- Uma regra minha de sempre.\n" + E2 + "\n\n" + listed].map(inOut), Array(2).fill(["written", true, true]).map((x, i) => (i ? ["written", false, true] : x)), "a code block opened inside a list or a quote ends where it ends: the section after it is found, and only one is kept");
  const shown = "# Eu\n\n```md\n    ```\n    x\n> ```\n```\n\n> ~~~\n> nunca fechado\n\nFim\n";
  eq(inOut(shown), ["written", true, true], "a code block that shows another one, and one its quote ended");
  const mixed = "# Eu\r\n\r\n" + S2 + "\n## Eu\n\r\nNota minha.\n\r\n" + E2 + "\r\nFim\n";
  eq([inOut(mixed), inOut(mixed.replace(S2, "  " + S2).replace(E2, "  " + E2))], Array(2).fill(["written", false, true]), "line ends of both kinds inside the section, and marks an editor indented: every byte stays");
  eq(inOut("# Eu\n\n```sh\nnpm test\n"), ["open-code-block", true, true], "a file whose last code block is never closed: refused, the rule would be code");
  fs.writeFileSync(mdA, "# Eu\n\n\n" + S2 + "\n## Título\n\nNota minha.\n\n- " + T1 + "\n" + E2 + "\n\n\nFim.\n");
  run("remove", L.ruleId(T1), "--write");
  eq(read(mdA), "# Eu\n\n\n" + S2 + "\n## Título\n\nNota minha.\n\n" + E2 + "\n\n\nFim.\n", "a line the user wrote inside the section stays, and the section with it");
  fs.rmSync(mdA); fs.rmSync(mdB); fs.writeFileSync(mdA, "# Um só\n");
  let hard = true; try { fs.linkSync(mdA, mdB); } catch { hard = false; }
  if (hard) { const r = run("apply", doc({ accept: [{ text: T1, from: simple }] }), "--write"); eq([r.j.files.map((f) => f.state), fs.statSync(mdA).ino === fs.statSync(mdB).ino, read(mdB).split(T1).length], [["written", "already"], true, 2], "two accounts sharing one file (a hard link) still share it"); fs.rmSync(mdB); }
  else skip("two accounts sharing one file (a hard link) still share it", "no hard links here");
  const hiddenIn = [0xad, 0x61c, 0x180e, 0x2060, 0xfe0f, 0x3164, 0xe0041, 0xa0, 0x2003].map((n) => why("Responde sempre" + String.fromCodePoint(n) + " em linguagem simples.", simple));
  eq([hiddenIn, why("``` abre um bloco de código e não o fecha", simple), why("Nunca mostres palavras-passe a ninguém.", simple)], [Array(9).fill("characters"), "markdown", null], "a rule holds nothing that can't be seen, opens no code block — and may speak of passwords, never hold one");

  // ---- what it never writes over ----
  const at = (text) => { fs.writeFileSync(mdA, text); fs.writeFileSync(mdB, "b\n"); return run("apply", doc({ accept: [{ text: T1, from: simple }] }), "--write"); };
  const state = (r) => r.j.files.map((f) => f.why || f.state);
  const START = O + " learn:start --" + ">", END = O + " learn:end --" + ">";
  eq([state(at(START + "\n- meio\n")), state(at(END + "\n" + START + "\n")), state(at([START, END, START, END].join("\n")))], Array(3).fill(["broken-section", "written"]), "a section with a mark missing, out of order or twice: that account is left alone, the others are written");
  const bytes = Buffer.from([0x23, 0x20, 0xe7, 0xe3, 0x6f, 0x0a]);
  fs.writeFileSync(mdA, bytes); fs.writeFileSync(mdB, "b\n");
  const enc = run("apply", doc({ accept: [{ text: T1, from: simple }] }), "--write");
  ok(state(enc)[0] === "not-utf8" && fs.readFileSync(mdA).equals(bytes) && enc.code === 1, "a file in another encoding is left alone, and the exit code says that not everything was written");
  fs.writeFileSync(mdA, [START, "## Minhas", "", ...Array.from({ length: 15 }, (_, i) => `- Regra número ${i} escrita à mão`), END].join("\n") + "\n");
  eq(state(run("apply", doc({ accept: [{ text: T1, from: simple }] }), "--write"))[0], "too-many", "15 rules at most: one has to go first");
  const target = path.join(HOME, "elsewhere.md");
  fs.writeFileSync(target, "outro\n");
  fs.unlinkSync(mdA);
  let linked = true;
  try { fs.symlinkSync(target, mdA); } catch { linked = false; }
  if (linked) { eq([state(run("apply", doc({ accept: [{ text: T1, from: simple }] }), "--write"))[0], read(target)], ["link", "outro\n"], "a CLAUDE.md that is a link is never written through"); fs.unlinkSync(mdA); }
  else skip("a CLAUDE.md that is a link is never written through", "no file links here");

  // ---- the index, the budget, the pages ----
  const st = JSON.parse(read(own)); st.last.at = new Date(Date.now() - 25 * 3600e3).toISOString(); fs.writeFileSync(own, JSON.stringify(st));
  eq(run("apply", doc({ accept: [{ text: T1, from: simple }] })).j.code, "collect-first", "evidence older than a day is collected again");
  const late = L.collect({ accounts: [{ name: ".claude", dir: A }], days: 14, budgetMs: -1 });
  ok(late.left === late.files && late.files > 0 && late.items.length === 0, "past its time it stops and says how many conversations it did not read");
  file(A, "big", Array.from({ length: 200 }, (_, i) => says("b" + i, ago(3, i), `nunca faças a coisa número ${i} ` + "palavra ".repeat(20))));
  const p1 = run("collect"), p2 = run("collect", "--page", "2");
  ok(p1.j.pages > 1 && p1.out.length < 30000 && p2.j.items.length > 0 && p1.j.items[0].id !== p2.j.items[0].id, "many corrections come in pages a session can read whole");
  const huge = path.join(A, "projects", "p1", "huge.jsonl");
  fs.writeFileSync(huge, says("h1", ago(1), "x".repeat(3 * 1024 * 1024)) + "\n" + "y".repeat(9 * 1024 * 1024) + "\n" + says("h2", ago(1), "nunca mais percas esta mensagem"));
  ok(/percas esta mensagem/.test(run("collect").out), "a line past the bound is skipped, the one after it (no line end) is read");
});
