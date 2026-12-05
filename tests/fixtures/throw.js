"use strict";

// --require'd into a spawned hook by tests/05-process.js: the hook's decide throws (crypto.createHash does) — the process must still
// exit 0 with no output.
const crypto = require("crypto");
crypto.createHash = () => { throw new Error("dmo test: an injected throw"); };
