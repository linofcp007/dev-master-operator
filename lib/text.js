"use strict";

/**
 * dev-master-operator — the bell's own words (zero-dependency). The operator writes TWO sentences of its own: the "waiting" toast, shown
 * when Claude Code waits for the user in a session whose dev-spec autopilot is on, and (1.3.0) the "resumed" one, shown when Claude
 * Code went on by itself after a usage limit there (quota_auto_resume_fired). Everything else a toast says is dev-spec's end
 * notice, already in its language — the project's for a run, the feature's for one feature (dev-spec-driven writes it). The language
 * here is the machine's (the OS locale, as Node's Intl reads it): the operator reads no dev-spec file to learn a project's language.
 * EN / PT (Portugal) / PT (Brazil) / ES; any other locale reads EN.
 */

// The toast's title: a product name, the same in every language.
const TITLE = "dev-spec";

const WAITING = {
  en: "The dev-spec autopilot is on in this Claude Code session, and Claude Code is waiting for you.",
  pt: "O dev-spec autopilot está ligado nesta sessão do Claude Code, e o Claude Code está à tua espera.",
  "pt-BR": "O dev-spec autopilot está ligado nesta sessão do Claude Code, e o Claude Code está esperando por você.",
  es: "dev-spec autopilot está activado en esta sesión de Claude Code, y Claude Code te está esperando.",
};

const RESUMED = {
  en: "The dev-spec autopilot goes on: Claude Code resumed this session after the usage limit.",
  pt: "O dev-spec autopilot continua: o Claude Code retomou esta sessão depois do limite de uso.",
  "pt-BR": "O dev-spec autopilot continua: o Claude Code retomou esta sessão depois do limite de uso.",
  es: "dev-spec autopilot continúa: Claude Code reanudó esta sesión tras el límite de uso.",
};

// The machine's locale tag (Intl's default: the OS user's locale on Windows, LANG / LC_* on POSIX), or "" when Intl can't say.
function machineLocale() {
  try { return String(Intl.DateTimeFormat().resolvedOptions().locale || ""); } catch { return ""; }
}

// A locale tag → the key of WAITING it reads: pt-BR → "pt-BR", any other pt → "pt", es → "es", else "en". `locale` given (a test, a
// caller that knows better) wins over the machine's.
function langOf(locale) {
  const tag = typeof locale === "string" ? locale : machineLocale();
  const m = /^([A-Za-z]{2,3})(?:[-_]([A-Za-z]{2}|\d{3}))?/.exec(tag.trim());
  if (!m) return "en";
  const lang = m[1].toLowerCase(), region = (m[2] || "").toUpperCase();
  if (lang === "pt") return region === "BR" ? "pt-BR" : "pt";
  return lang === "es" ? "es" : "en";
}

const waiting = (locale) => WAITING[langOf(locale)];
const resumed = (locale) => RESUMED[langOf(locale)];

module.exports = { TITLE, WAITING, RESUMED, waiting, resumed, langOf };
