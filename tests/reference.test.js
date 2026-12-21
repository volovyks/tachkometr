// Reference cars: 20 real cars.csv rows (petrol, diesel, LPG, hybrid, plug-in hybrid, EV; new and old;
// with luxury tax; class-estimated) x 4 driver profiles. Inputs are frozen in tests/fixtures/,
// so a number changes only when a formula changes.
// Changed a formula on purpose? node tests/update-reference.js, review git diff and commit it with the change.
"use strict";
const {describe, it} = require("node:test");
const assert = require("node:assert/strict");
const {readJson} = require("./lib/model");
const {PROFILES, FIELDS, frozenModel, compute, EXPECTED} = require("./lib/reference");

const want = readJson(EXPECTED);
const got = compute(frozenModel());

describe("reference cars", () => {
  it("the set of cars is the same", () => assert.deepEqual(Object.keys(got).sort(), Object.keys(want).sort()));
  for (const id of Object.keys(want)){
    describe(want[id].name, () => {
      for (const p of Object.keys(PROFILES)){
        it(p, () => {
          const g = got[id] && got[id][p], w = want[id][p];
          assert.ok(g, `${id}: no calculation`);
          const diff = FIELDS.filter(k => Math.abs(g[k] - w[k]) > 0.5).map(k => `${k}: ${w[k]} → ${g[k]}`);
          assert.equal(diff.length, 0, `${id} (${p}) changed: ${diff.join("; ")}. If the formula was changed on purpose: node tests/update-reference.js`);
        });
      }
    });
  }
});
