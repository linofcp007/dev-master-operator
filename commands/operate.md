---
description: Where dev-spec's autopilot run stands and what the next one would take — the line that starts it stays yours to type.
disable-model-invocation: true
---

The user asked where dev-spec-driven's autopilot run stands. Show them with dev-spec-driven's own CLI — nothing of yours in its
place:

1. Run `dev-spec run report`, then `dev-spec run plan`, from the project's folder, each with the runnable CLI line dev-spec-driven's
   MCP server names in its instructions (a plugin install puts no `dev-spec` on PATH: that line is
   `node "<its plugin folder>/cli/dev-spec.js" …`); the bare `dev-spec` only when it is on PATH.
2. Show both outputs exactly as printed, the report first: never a summary in their place, never a line left out. Then stop.

- If dev-spec-driven is not installed, or it says it has no `run` command, say that dev-master-operator needs dev-spec-driven
  1.47.0 or later (install or update it with /plugin), and stop.
- The plan names the line that starts a run. Never type it, never put it in a prompt, a schedule (CronCreate, ScheduleWakeup,
  /loop) or a new Claude Code process (`claude -p`, `claude --bg`): only the user starts a run, by typing it. If they ask you to,
  say so.
- This message ended any autopilot run that was on in this session — any message the user types ends one. The report shows where
  it stopped.
- Never approve a phase, sign anything off, merge or push for this command.

Answer in the user's language (EN / PT / ES). This command reads no arguments.
