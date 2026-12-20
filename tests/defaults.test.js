// defaults.json: dates, amounts set by law and prices that everything on the site is computed from.
// These are the 1 January reminders: they fail or warn when something is out of date (see docs/updating-data.md).
"use strict";
const {describe, it} = require("node:test");
const assert = require("node:assert/strict");
const {loadModel} = require("./lib/model");

const m = loadModel();
const d = m.defaults, sh = m.sh, law = d.law || {};
const today = new Date(), year = today.getFullYear();

describe("defaults.json", () => {
  it("updated is a YYYY-MM-DD date and not in the future", () => {
    const upd = new Date(d.updated + "T00:00:00Z");
    assert.ok(!isNaN(upd), "updated must be a YYYY-MM-DD date");
    assert.ok(upd <= today, "updated is in the future");
    const age = Math.floor((today - upd) / 864e5);
    if (age > 45) console.warn(`! Fuel prices and exchange rates are ${age} days old: scripts/set_prices.py`);
  });
  it("the reference year for car age = the year of updated", () => assert.equal(m.nowYear(), +d.updated.slice(0, 4)));
  it(`law.byYear has a row for ${year} (subsistence minimum, minimum wage)`, () => {
    assert.ok(law.byYear && law.byYear[String(year)], `add law.byYear["${year}"] to site/defaults.json`);
    if (+law.luxListYear < year) console.warn(`! The luxury tax list is for ${law.luxListYear}; the Ministry of Economy publishes a new one by 1 February`);
  });
  it("pension levy thresholds come from the current year's subsistence minimum", () => {
    const ys = Object.keys(law.byYear || {}).map(Number).filter(y => y <= year);
    const lw = law.byYear[String(Math.max(...ys))];
    assert.deepEqual([...sh.pensionUah], [165 * lw.livingWageUah, 290 * lw.livingWageUah]);
  });
  it("the luxury tax in dollars = the hryvnia amount at the rate", () => assert.ok(Math.abs(sh.luxTax - law.luxTaxUah / m.rates().UAH) <= 1));
  it("fuel and electricity prices in dollars = hryvnia prices at the rate (±2%)", () => {
    const uah = d.pricesUah || {}, r = m.rates().UAH, off = [];
    for (const k of Object.keys(uah)){
      const usd = d.settings[k];
      if (!(Math.abs(usd * r - uah[k]) / uah[k] <= 0.02)) off.push(`${k}: $${usd} × ${r} = ${Math.round(usd * r * 100) / 100} UAH, but pricesUah has ${uah[k]}`);
    }
    assert.equal(off.join("; "), "");
  });
  it("settings from defaults.json reached the calculation", () => {
    for (const k of Object.keys(d.settings)) assert.equal(sh[k], +d.settings[k], k);
    for (const k of Object.keys(d.builtIn)){
      if (Array.isArray(d.builtIn[k])) assert.deepEqual([...sh[k]], d.builtIn[k], k);
      else assert.equal(sh[k], +d.builtIn[k], k);
    }
  });
  it("all settings are finite numbers", () => {
    const off = Object.keys(sh).filter(k => ![].concat(sh[k]).every(x => isFinite(x)));
    assert.equal(off.join(", "), "");
  });
});
