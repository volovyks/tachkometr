// Еталонні авто: 20 реальних рядків cars.csv (бензин, дизель, газ, гібрид, плагін-гібрид, електро; нові й старі;
// з податком на розкіш; оцінені за класом) × 4 профілі водіїв. Вхідні дані заморожені в tests/fixtures/,
// тож число змінюється лише тоді, коли змінюється формула.
// Змінили формулу навмисно? node tests/update-reference.js, переглянути git diff і закомітити разом зі зміною.
"use strict";
const {describe, it} = require("node:test");
const assert = require("node:assert/strict");
const {readJson} = require("./lib/model");
const {PROFILES, FIELDS, frozenModel, compute, EXPECTED} = require("./lib/reference");

const want = readJson(EXPECTED);
const got = compute(frozenModel());

describe("еталонні авто", () => {
  it("набір авто той самий", () => assert.deepEqual(Object.keys(got).sort(), Object.keys(want).sort()));
  for (const id of Object.keys(want)){
    describe(want[id].name, () => {
      for (const p of Object.keys(PROFILES)){
        it(p, () => {
          const g = got[id] && got[id][p], w = want[id][p];
          assert.ok(g, `${id}: немає розрахунку`);
          const diff = FIELDS.filter(k => Math.abs(g[k] - w[k]) > 0.5).map(k => `${k}: ${w[k]} → ${g[k]}`);
          assert.equal(diff.length, 0, `${id} (${p}) змінилося: ${diff.join("; ")}. Якщо формулу змінено навмисно: node tests/update-reference.js`);
        });
      }
    });
  }
});
