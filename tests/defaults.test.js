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
  it("updated — дата РРРР-ММ-ДД і не в майбутньому", () => {
    const upd = new Date(d.updated + "T00:00:00Z");
    assert.ok(!isNaN(upd), "updated має бути датою РРРР-ММ-ДД");
    assert.ok(upd <= today, "updated у майбутньому");
    const age = Math.floor((today - upd) / 864e5);
    if (age > 45) console.warn(`! Ціни пального й курси старші за ${age} днів: scripts/set_prices.py`);
  });
  it("рік відліку віку авто = рік updated", () => assert.equal(m.nowYear(), +d.updated.slice(0, 4)));
  it(`law.byYear має рядок для ${year} (прожитковий мінімум, мінімалка)`, () => {
    assert.ok(law.byYear && law.byYear[String(year)], `додайте law.byYear["${year}"] у defaults.json`);
    if (+law.luxListYear < year) console.warn(`! Перелік податку на розкіш за ${law.luxListYear} рік; Мінекономіки публікує новий до 1 лютого`);
  });
  it("пороги пенсійного збору — з прожиткового мінімуму поточного року", () => {
    const ys = Object.keys(law.byYear || {}).map(Number).filter(y => y <= year);
    const lw = law.byYear[String(Math.max(...ys))];
    assert.deepEqual([...sh.pensionUah], [165 * lw.livingWageUah, 290 * lw.livingWageUah]);
  });
  it("податок на розкіш у доларах = гривнева сума за курсом", () => assert.ok(Math.abs(sh.luxTax - law.luxTaxUah / m.rates().UAH) <= 1));
  it("ціни пального й електрики в доларах = гривневі ціни за курсом (±2%)", () => {
    const uah = d.pricesUah || {}, r = m.rates().UAH, off = [];
    for (const k of Object.keys(uah)){
      const usd = d.settings[k];
      if (!(Math.abs(usd * r - uah[k]) / uah[k] <= 0.02)) off.push(`${k}: $${usd} × ${r} = ${Math.round(usd * r * 100) / 100} грн, а в pricesUah ${uah[k]}`);
    }
    assert.equal(off.join("; "), "");
  });
  it("налаштування з defaults.json потрапили в розрахунок", () => {
    for (const k of Object.keys(d.settings)) assert.equal(sh[k], +d.settings[k], k);
    for (const k of Object.keys(d.builtIn)){
      if (Array.isArray(d.builtIn[k])) assert.deepEqual([...sh[k]], d.builtIn[k], k);
      else assert.equal(sh[k], +d.builtIn[k], k);
    }
  });
  it("усі налаштування — скінченні числа", () => {
    const off = Object.keys(sh).filter(k => ![].concat(sh[k]).every(x => isFinite(x)));
    assert.equal(off.join(", "), "");
  });
});
