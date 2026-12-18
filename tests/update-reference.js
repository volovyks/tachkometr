#!/usr/bin/env node
// Rewrites tests/fixtures/reference-expected.json from the current calc() in index.html.
// Run it only after a deliberate change in the formulas, and look at the diff (git diff) before committing:
// every changed number should be explained by the change you made.
"use strict";
const fs = require("fs"), path = require("path");
const {frozenModel, compute, EXPECTED} = require("./lib/reference");
const {ROOT} = require("./lib/model");
const out = compute(frozenModel());
fs.writeFileSync(path.join(ROOT, EXPECTED), JSON.stringify(out, null, 1) + "\n");
console.log(`${EXPECTED}: ${Object.keys(out).length} авто оновлено`);
