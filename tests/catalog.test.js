// The whole catalogue on live data (cars.csv + defaults.json): every car under many settings
// gives no NaN and no negative amounts, the parts add up to the total, and each setting moves
// the total the right way for every car. A failure here is more often a data error than a formula error.
"use strict";
const {describe, it} = require("node:test");
const assert = require("node:assert/strict");
const {loadModel} = require("./lib/model");

const m = loadModel();
const cars = m.cars, NOW = m.nowYear();
const near = (a, b, tol) => Math.abs(a - b) <= tol;
// up to 5 examples for the message
function bad(list, what){ return list.length ? `${list.length} cars: ${what} (e.g. ${list.slice(0, 5).join(", ")})` : ""; }
function each(fn){ const out = []; for (const c of cars){ const r = fn(c); if (r) out.push(typeof r === "string" ? r : c.id); } return out; }

describe("input data the cost is calculated from", () => {
  it("the catalog loaded", () => assert.ok(cars.length > 10000, `only ${cars.length} cars`));
  it("price is above 0", () => assert.equal(bad(each(c => !(c.value > 0)), "no price"), ""));
  it("fuel or electricity consumption is above 0", () => assert.equal(bad(each(c => !(c.cons > 0)), "no consumption"), ""));
  it("plug-in hybrids have electricity consumption and a share of driving on it", () =>
    assert.equal(bad(each(c => c.fuel === "phev" && !(c.consE > 0 && c.evShare > 0 && c.evShare <= 100)), "no PHEV data"), ""));
  it("depreciation is 0 to 30% per year", () => assert.equal(bad(each(c => !(c.dep > 0 && c.dep <= 30) && `${c.id} (${c.dep})`), "odd depreciation"), ""));
  it("model year is not in the future", () => assert.equal(bad(each(c => c.year > NOW && `${c.id} (${c.year})`), "year after the price year"), ""));
  it("showroom price is not below the current price (except rare ones)", () => {
    // collectors' cars may cost more than new; more than a handful means a units or column mix-up
    const up = each(c => c.newPrice > 0 && c.value > c.newPrice * 1.5);
    assert.ok(up.length <= 50, bad(up, "current price is 1.5 times the showroom price"));
  });
});

describe("every car with different settings", () => {
  const SETTINGS = [{}, {km: 0}, {km: 60000}, {years: 1}, {years: 0.5}, {years: 10}, {kasko: 2}, {gbo: 2}, {homeShare: 0}, {phevEl: 0}, {phevEl: 100}, {svcMode: 1}, {svcMode: 2}, {cityShare: 100}, {cityShare: 0}, {night: 0}, {rate: 0}, {sellPct: 0}];
  const PARTS = ["energy", "other", "depYr", "opp", "extra"];
  for (const o of SETTINGS){
    it(JSON.stringify(o), () => m.with(o, () => {
      const nan = [], sum = [], cash = [], chart = [];
      for (const c of cars){
        const r = m.calc(c);
        if (![...PARTS, "total", "svc", "fees", "endValue"].every(k => isFinite(r[k]) && r[k] >= 0)) nan.push(c.id);
        if (!near(PARTS.reduce((s, k) => s + r[k], 0), r.total, 0.01)) sum.push(c.id);
        if (!near(r.cash[r.cash.length - 1] - r.back, r.total * r.N, 1)) cash.push(c.id);
        if (Number.isInteger(r.N) && !near(r.cum[r.N], r.total * r.N, 1)) chart.push(c.id);
      }
      assert.equal([bad(nan, "NaN or a negative part"), bad(sum, "the parts do not add up to the total"),
        bad(cash, "money by period does not match the total"), bad(chart, "the chart by year does not match the total")].filter(Boolean).join("; "), "");
    }));
  }
  it("the default total is $1,500 to $80,000 per year", () =>
    assert.equal(bad(each(c => { const t = m.calc(c).total; return (t < 1500 || t > 80000) && `${c.id} ($${Math.round(t)})`; }), "total out of range"), ""));
});

// a change of one setting moves every car's total the expected way
describe("direction of each setting's effect (for every car)", () => {
  function cmp(a, b, pick, test, what){
    const out = [];
    for (const c of cars){
      const x = pick(m.calcWith(c, a)), y = pick(m.calcWith(c, b));
      if (!test(x, y, c)) out.push(`${c.id} (${Math.round(x)} → ${Math.round(y)})`);
    }
    assert.equal(bad(out, what), "");
  }
  const total = r => r.total, energy = r => r.energy;
  it("more mileage costs more", () => cmp({km: 10000}, {km: 20000}, total, (x, y) => y > x, "20,000 km is not more expensive than 10,000"));
  it("longer ownership means fewer one-off costs per year", () => cmp({years: 2}, {years: 6}, r => r.extra, (x, y) => y < x, "one-off costs per year do not drop"));
  it("a higher deposit rate means more lost income", () => cmp({rate: 3}, {rate: 8}, r => r.opp, (x, y) => y > x, "income does not grow"));
  it("comprehensive insurance adds costs", () => {
    cmp({kasko: 0}, {kasko: 1}, total, (x, y) => y > x, "mini comprehensive adds nothing");
    cmp({kasko: 0}, {kasko: 2}, total, (x, y) => y > x, "full comprehensive adds nothing");
  });
  // a car that stands still, is driven as usual, or a huge distance: no part of the cost may get cheaper with more kilometres
  // (income lost and the selling loss do: they are a share of the car's value, which falls)
  const KMS = [0, 5000, 15000, 40000, 100000, 250000];
  KMS.slice(1).forEach((km, i) => it(`${km} km a year costs no less than ${KMS[i]}, part by part`, () => {
    for (const part of ["energy", "maint", "tires", "rep", "depYr", "total"])
      cmp({km: KMS[i]}, {km}, r => r[part], (x, y) => y >= x - 0.01, part + " fell");
  }));
  it("servicing: yourself < independent shop < dealer", () => {
    cmp({svcMode: 2}, {svcMode: 0}, r => r.maint, (x, y) => y > x, "the shop is not more expensive than doing it yourself");
    cmp({svcMode: 0}, {svcMode: 1}, r => r.maint, (x, y) => y > x, "the dealer is not more expensive than the shop");
  });
  it("pricier petrol: more for petrol cars, hybrids and PHEVs; no change for EVs, diesel and LPG", () =>
    cmp({}, {fuelPrice: 2.5}, energy, (x, y, c) => ["petrol", "hybrid", "phev"].includes(c.fuel) ? y > x : y === x, "wrong direction"));
  it("pricier electricity: more for EVs and PHEVs, the rest unchanged", () =>
    cmp({}, {elecPrice: 0.2}, energy, (x, y, c) => ["ev", "phev"].includes(c.fuel) ? y > x : y === x, "wrong direction"));
  it("more home charging makes EVs and PHEVs cheaper", () =>
    cmp({homeShare: 20}, {homeShare: 90}, energy, (x, y, c) => ["ev", "phev"].includes(c.fuel) ? y < x : y === x, "wrong direction"));
  it("city instead of highway: combustion costs more, hybrids and EVs less", () =>
    cmp({cityShare: 0}, {cityShare: 100}, energy, (x, y, c) => ["petrol", "diesel", "lpg"].includes(c.fuel) ? y > x : y < x, "wrong direction"));
  it("an LPG kit on a petrol car makes fuel cheaper; others unchanged", () =>
    cmp({gbo: 0}, {gbo: 1}, energy, (x, y, c) => c.fuel === "petrol" ? y < x : y === x, "wrong direction"));
  it("EVs do not pay the pension levy", () => assert.equal(bad(each(c => c.fuel === "ev" && m.calc(c).levy > 0), "an EV with the levy"), ""));
  it("the pension levy only for cars with a showroom price of the current year", () =>
    assert.equal(bad(each(c => m.calc(c).levy > 0 && !(c.year === NOW && c.newPrice > 0)), "the levy on a car that is not new"), ""));
  it("the luxury tax only for cars on the list while they are not older than the limit", () =>
    assert.equal(bad(each(c => { const t = m.calc(c).tax; return (t > 0) !== (c.luxAge > 0 && NOW - c.year <= c.luxAge); }), "tax not according to the list"), ""));
});

// a change of more than 1% means the live calculation moved: formulas, prices in defaults.json or the car's data
// update the number together with a deliberate change
describe("reference on live data", () => {
  const REF = {"qashqai-23": 6265};
  for (const [id, want] of Object.entries(REF)){
    it(id, () => {
      const c = m.byId(id); assert.ok(c, `reference car ${id} is not in cars.csv`);
      const got = m.calc(c).total;
      assert.ok(Math.abs(got - want) / want <= 0.01, `${id}: ${Math.round(got)} $/year instead of ≈${want} (formulas, prices or data changed?)`);
    });
  }
});
