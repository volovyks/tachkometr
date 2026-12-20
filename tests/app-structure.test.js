// app.js is one big function: two top-level `function x` or `var x` with the same name do not fail, the later one
// silently replaces the earlier everywhere (that is how «140 523 грн грн» got into the insurance note). Catch it here.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");

test("app.js: жодна функція чи змінна верхнього рівня не оголошена двічі", () => {
  const seen = new Map(), dup = [];
  fs.readFileSync(path.join(__dirname, "..", "site", "app.js"), "utf8").split("\n").forEach((l, i) => {
    const m = /^  (?:function\s+([\w$]+)|var\s+([\w$]+))/.exec(l);
    if (!m) return;
    const n = m[1] || m[2];
    if (seen.has(n)) dup.push(n + " (рядки " + seen.get(n) + " і " + (i + 1) + ")");
    else seen.set(n, i + 1);
  });
  assert.deepStrictEqual(dup, []);
});
