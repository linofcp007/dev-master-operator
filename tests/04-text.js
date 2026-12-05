// The operator's own words (lib/text.js): one sentence, the machine's language.
"use strict";

const H = require("./harness.js");
const { ok, eq } = H;
const T = require("../lib/text.js");

H.main(() => {
  eq(T.TITLE, "dev-spec", "the toast's title is the product's name, in every language");
  for (const [tag, lang] of [["en-US", "en"], ["en-GB", "en"], ["pt-PT", "pt"], ["pt", "pt"], ["pt-BR", "pt-BR"], ["pt_BR.UTF-8", "pt-BR"], ["pt_PT.UTF-8", "pt"],
    ["es-ES", "es"], ["es-419", "es"], ["es_MX", "es"], ["fr-FR", "en"], ["de", "en"], ["C", "en"], ["POSIX", "en"], ["", "en"], ["ptx-ZZ", "en"], ["portuguese", "en"],
    ["PT-br", "pt-BR"], ["ES", "es"]]) {
    eq(T.langOf(tag), lang, `locale ${JSON.stringify(tag)} → ${lang}`);
  }
  const keys = Object.keys(T.WAITING).sort();
  eq(keys, ["en", "es", "pt", "pt-BR"], "the waiting sentence exists in EN, PT, PT-BR and ES");
  const texts = keys.map((k) => T.WAITING[k]);
  ok(texts.every((t) => typeof t === "string" && t.length > 20 && t.includes("dev-spec autopilot") && t.includes("Claude Code")) && new Set(texts).size === texts.length,
    "each one names the dev-spec autopilot and Claude Code, and each language has its own words");
  eq(T.waiting("es-ES"), T.WAITING.es, "waiting(locale) is the sentence of that locale's language");
  ok(Object.values(T.WAITING).includes(T.waiting()), "waiting() with no locale reads the machine's (one of the four)");
  {
    const saved = Intl.DateTimeFormat;
    Intl.DateTimeFormat = function () { throw new Error("no ICU here"); };
    let r;
    try { r = T.waiting(); } finally { Intl.DateTimeFormat = saved; }
    eq(r, T.WAITING.en, "an Intl that can't say the machine's locale → EN, never a throw");
  }
});
