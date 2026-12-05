// The contract with dev-spec-driven: the two OS-temp names, pinned with a fixed session id (dev-spec-driven's tests pin the same).
"use strict";

const path = require("path");
const H = require("./harness.js");
const { eq, ok } = H;
const { flagFile } = require("../hooks/notify-hook.js");

// dev-spec-driven hooks/hook-utils.js sessionFlagFile(kind, id) = <os.tmpdir()>/dev-spec-<kind>-<sha1(String(id)) first 16 hex>.flag:
// the grant is sessionFlagFile("autopilot", id), the end notice sessionFlagFile("autopilot-end", id) (≤ 1 KB, the text only).
// FROZEN for the operator round (dev-spec-driven 1.47.0 / dev-master-operator 1.0.0): a change on either side is a change on both.
const SID = "16df1e86-5bd9-41e3-9103-241b2b1595df";
const PINNED = { autopilot: "dev-spec-autopilot-c448625feaa107e6.flag", "autopilot-end": "dev-spec-autopilot-end-c448625feaa107e6.flag" };

H.main(() => {
  const dir = path.join(path.sep, "some", "temp");
  for (const [kind, name] of Object.entries(PINNED)) {
    eq(flagFile(kind, SID, dir), path.join(dir, name), `flagFile("${kind}", ${SID}) = <temp>/${name} — dev-spec-driven's sessionFlagFile`);
  }
  eq(path.basename(flagFile("autopilot", " " + SID, dir)), "dev-spec-autopilot-f359612b4f038f45.flag", "the id is hashed as given — a space before it is part of it (String(id), no trim)");
  ok(H.flagName("autopilot-end", SID) === PINNED["autopilot-end"], "the tests' own fixture name agrees with the pin (the fixtures plant what dev-spec writes)");
});
