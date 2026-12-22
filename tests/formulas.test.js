// Unit tests of the formulas: a made-up car with simple numbers, expected values worked out by hand.
// Inputs are frozen (tests/fixtures/defaults-2026-12-16.json, "today" = 2026-12-16), so the tests do not
// depend on price updates or the calendar. A failure means a formula in calc() changed:
// if the change is deliberate, fix the expectation here and the «Як ми рахуємо» text on the site.
"use strict";
const {describe, it} = require("node:test");
const assert = require("node:assert/strict");
const {loadModel, readJson, readText} = require("./lib/model");

const m = loadModel({defaults: readJson("tests/fixtures/defaults-2026-12-16.json"), csv: readText("tests/fixtures/reference-cars.csv"), today: "2026-12-16"});
const NOW = m.nowYear();
const UAH = 45.33;

function close(got, want, msg, tol = 0.01){
  assert.ok(Number.isFinite(got), `${msg}: got ${got}`);
  assert.ok(Math.abs(got - want) <= tol, `${msg}: got ${got}, expected ${want}`);
}
// the made-up car: petrol sedan, compact, 1.6 l, $10 000, 5 years old, 10%/yr, 7 l/100 km, $300 repairs
const car = o => m.car(o);
const calc = (o, set = {}, km) => m.calcWith(car(o), set, km);

describe("settings snapshot the expectations are calculated from", () => {
  it("default settings", () => {
    const s = m.sh;
    assert.equal(NOW, 2026);
    assert.deepEqual([s.km, s.years, s.refKm, s.cityShare, s.homeShare, s.night], [15000, 3, 15000, 50, 60, 1]);
    assert.deepEqual([s.fuelPrice, s.dieselPrice, s.lpgPrice, s.elecPrice, s.pubPrice, s.nightFactor], [1.73, 2.01, 1.29, 0.095, 0.53, 0.5]);
    assert.deepEqual([s.rate, s.swapIce, s.swapEv, s.sellPct, s.parkMonth, s.evExtra, s.dieselReal, s.phevReal], [4.5, 500, 1000, 3, 25, 18, 12, 0.75]);
  });
});

describe("fuel and charging", () => {
  it("petrol: km × l/100 km × price", () => close(calc({}).energy, 15000 * 7 * 1.73 / 100, "energy"));
  it("mileage from the second argument of calc()", () => close(m.calc(car(), 10000).energy, 10000 * 7 * 1.73 / 100, "energy at 10,000 km"));
  it("negative mileage counts as 0", () => {
    const r = calc({}, {km: -5000});
    assert.equal(r.energy, 0); assert.equal(r.perKm, null);
  });
  it("0 km: no fuel cost, but the cost per km of fuel stays known", () => {
    const r = calc({}, {km: 0});
    assert.equal(r.energy, 0); close(r.energyPerKm * 100, 7 * 1.73, "per 100 km");
  });
  it("0 km: the shared message counts 0 km, not the default mileage", () => {
    const c = m.byId("octavia") || m.cars[0];
    const msg = km => m.with({km}, () => m.api.shareCarText(c));
    assert.match(msg(0), /при 0 км на рік/);
    assert.notEqual(msg(0).match(/≈[^≈]*?(?:місяць|рік)/)[0], msg(15000).match(/≈[^≈]*?(?:місяць|рік)/)[0]);
  });
  it("city: petrol +20% in the city, −15% on the highway, linear in between", () => {
    const base = 15000 * 7 * 1.73 / 100;
    close(calc({}, {cityShare: 100}).energy, base * 1.2, "100% city");
    close(calc({}, {cityShare: 0}).energy, base * 0.85, "100% highway");
    close(calc({}, {cityShare: 75}).energy, base * 1.1, "75% city");
    close(calc({}, {cityShare: 150}).energy, base * 1.2, "over 100% is clipped");
  });
  it("diesel: official consumption +12% (owners on AUTO.RIA)", () => {
    close(calc({fuel: "diesel", cons: 6}).energy, 15000 * 6 * 1.12 * 2.01 / 100, "diesel from the official figure");
  });
  it("diesel estimated by class: no +12%", () => {
    close(calc({fuel: "diesel", cons: 6, est: true}).energy, 15000 * 6 * 2.01 / 100, "estimated diesel");
  });
  it("factory LPG (lpg): the LPG price", () => close(calc({fuel: "lpg", cons: 8}).energy, 15000 * 8 * 1.29 / 100, "lpg"));
  it("hybrid: −5% in the city, +10% on the highway", () => {
    const base = 15000 * 5 * 1.73 / 100;
    close(calc({fuel: "hybrid", cons: 5}).energy, base, "50/50");
    close(calc({fuel: "hybrid", cons: 5}, {cityShare: 100}).energy, base * 0.95, "city");
    close(calc({fuel: "hybrid", cons: 5}, {cityShare: 0}).energy, base * 1.1, "highway");
  });
  it("EV: +18% on the official figure, average price of home (night tariff) and fast stations", () => {
    const kwh = 0.6 * 0.095 * 0.5 + 0.4 * 0.53;
    close(calc({fuel: "ev", cons: 16}).energy, 15000 * 16 * 1.18 * kwh / 100, "EV");
    close(calc({fuel: "ev", cons: 16}, {homeShare: 100, night: 0}).energy, 15000 * 16 * 1.18 * 0.095 / 100, "home only, day tariff");
    close(calc({fuel: "ev", cons: 16}, {homeShare: 0}).energy, 15000 * 16 * 1.18 * 0.53 / 100, "fast stations only");
    close(calc({fuel: "ev", cons: 16}, {cityShare: 100}).energy, 15000 * 16 * 1.18 * kwh / 100 * 0.9, "city −10%");
    close(calc({fuel: "ev", cons: 16}, {cityShare: 0}).energy, 15000 * 16 * 1.18 * kwh / 100 * 1.2, "highway +20%");
  });
  it("EV: no more than one full charge a night at home, the rest at fast stations", () => {
    const e = {fuel: "ev", cons: 16, range: 220};
    close(calc(e).energy, calc({fuel: "ev", cons: 16}).energy, "usual mileage: no change");
    const h = 220 * 0.85 * 365 / 200000;
    close(calc(e, {km: 200000}).energy, 200000 * 16 * 1.18 * (h * 0.0475 + (1 - h) * 0.53) / 100, "200,000 km");
  });
  it("EVs do not depend on the petrol price", () => {
    assert.equal(calc({fuel: "ev", cons: 16}, {fuelPrice: 5}).energy, calc({fuel: "ev", cons: 16}).energy);
  });
  const kwh = 0.6 * 0.095 * 0.5 + 0.4 * 0.53; // 60% at home by the night tariff, 40% at fast stations
  const phev = {fuel: "phev", cons: 6, consE: 18, evShare: 60};
  const phevCost = (km, sh, price) => km * (sh * 18 * 1.18 * price + (1 - sh) * 6 * 1.73) / 100;
  it("plug-in hybrid: electricity share × 0.75, charged where the settings say", () => {
    close(calc(phev).energy, phevCost(15000, 0.45, kwh), "PHEV");
    close(calc(phev, {homeShare: 100}).energy, phevCost(15000, 0.45, 0.0475), "at home only");
    close(calc(phev, {homeShare: 0}).energy, phevCost(15000, 0.45, 0.53), "at fast stations only");
  });
  it("plug-in hybrid: no more electric distance than one charge a day gives", () => {
    const c = {...phev, range: 40};
    close(calc(c).energy, phevCost(15000, 0.45, kwh), "usual mileage: no change");
    close(calc(c, {km: 40000}).energy, phevCost(40000, 40 * 0.85 * 365 / 40000, kwh), "40,000 km");
  });
  it("plug-in hybrid: the electricity share set by the user is used for every car and mileage", () => {
    close(calc({...phev, range: 40}, {phevEl: 80, km: 40000}).energy, phevCost(40000, 0.8, kwh), "80%");
    close(calc(phev, {phevEl: 0}).energy, phevCost(15000, 0, kwh), "petrol only");
  });
  it("plug-in hybrid: an electricity share over 100% is clipped", () => {
    const want = 15000 * (0.75 * 18 * 1.18 * kwh + 0.25 * 6 * 1.73) / 100;
    close(calc({fuel: "phev", cons: 6, consE: 18, evShare: 150}).energy, want, "PHEV 150%");
  });
  it("plug-in hybrid in the city: the petrol part as a hybrid, the electric part as an EV", () => {
    const sh = 0.45;
    close(calc({fuel: "phev", cons: 6, consE: 18, evShare: 60}, {cityShare: 100}).energy, 15000 * (sh * 18 * 0.9 * 1.18 * kwh + (1 - sh) * 6 * 0.95 * 1.73) / 100, "PHEV city");
  });
});

describe("LPG kit", () => {
  it("already installed: LPG, consumption +20%, kit servicing $30 per 15,000 km", () => {
    const r = calc({}, {gbo: 1});
    close(r.energy, 15000 * 7 * 1.2 * 1.29 / 100, "energy on LPG");
    close(r.gboSvc, 30, "LPG kit servicing"); assert.equal(r.gboInst, 0); assert.equal(r.gbo, true);
  });
  it("LPG kit servicing grows with mileage", () => close(calc({}, {gbo: 1, km: 30000}).gboSvc, 60, "30,000 km"));
  it("will install: $550 once, in one-off costs", () => {
    const r = calc({}, {gbo: 2});
    assert.equal(r.gboInst, 550); close(r.swap, 500 + 550, "one-off at purchase");
  });
  it("will install on direct injection (TSI, TFSI, GDI…): $1,100", () => {
    assert.equal(calc({name: "Skoda Octavia 1.4 TSI"}, {gbo: 2}).gboInst, 1100);
    assert.equal(calc({engine: "2.0 TFSI"}, {gbo: 2}).gboInst, 1100);
    assert.equal(calc({name: "Hyundai Tucson 1.6 T-GDI"}, {gbo: 2}).gboInst, 1100);
  });
  for (const fuel of ["diesel", "hybrid", "phev", "ev", "lpg"]){
    it(`for ${fuel} an LPG kit changes nothing`, () => {
      const o = {fuel, consE: 18, evShare: 50};
      const a = calc(o, {gbo: 2}), b = calc(o);
      assert.equal(a.gbo, false); assert.equal(a.total, b.total);
    });
  }
});

describe("insurance (compulsory by displacement) and comprehensive", () => {
  const ins = (o) => calc(o).ins;
  it("displacement bands: up to 1.6 l, up to 2 l, up to 3 l, more", () => {
    assert.equal(ins({cc: 1600}), Math.round(3100 / UAH));
    assert.equal(ins({cc: 1601}), Math.round(3500 / UAH));
    assert.equal(ins({cc: 2000}), Math.round(3500 / UAH));
    assert.equal(ins({cc: 2001}), Math.round(3600 / UAH));
    assert.equal(ins({cc: 3000}), Math.round(3600 / UAH));
    assert.equal(ins({cc: 3001}), Math.round(5100 / UAH));
  });
  it("EV: its own price, displacement does not matter", () => assert.equal(ins({fuel: "ev", cc: 0}), Math.round(3100 / UAH)));
  it("displacement from the name or engine when engine_cc is empty", () => {
    assert.equal(ins({cc: 0, name: "Testmobile", engine: "2.5 бензин"}), Math.round(3600 / UAH));
    assert.equal(ins({cc: 0, name: "Testmobile 1.8 T"}), Math.round(3500 / UAH));
  });
  it("unknown displacement: estimate $50 + price/400", () => assert.equal(ins({cc: 0, name: "Testmobile"}), Math.round(50 + 10000 / 400)));
  it("mini comprehensive: $200 per year", () => close(calc({}, {kasko: 1}).kasko, 200, "mini"));
  it("full comprehensive: 3% of the car's average value for each year", () => {
    const v = [10000, 9000, 9000 * 0.903, 9000 * 0.903 * 0.906];
    const want = [0, 1, 2].map(t => (v[t] + v[t + 1]) / 2 * 0.03).reduce((a, b) => a + b) / 3;
    close(calc({}, {kasko: 2}).kasko, want, "full");
  });
  it("fees = compulsory insurance + comprehensive + tax + parking", () => {
    const r = calc({}, {kasko: 1});
    close(r.fees, 68 + 200 + 0 + 25 * 12, "fees");
  });
  it("parking: $ per month × 12", () => close(calc({}, {parkMonth: 0}).fees, 68, "without parking"));
});

describe("servicing", () => {
  const maint = (o, s = {}, km) => calc(o, s, km).maint;
  it("by class at 15,000 km: compact petrol $220", () => assert.equal(maint({}), 220));
  it("half from time, half from mileage", () => {
    close(maint({}, {km: 30000}), 330, "30,000 km");
    close(maint({}, {km: 0}), 110, "0 km");
  });
  it("classes: small, mid, large; a crossover one class up; a pickup as an off-roader", () => {
    assert.equal(maint({size: "small"}), 180);
    assert.equal(maint({size: "mid"}), 260);
    assert.equal(maint({size: "large"}), 320);
    assert.equal(maint({body: "suv", size: "compact"}), 260);
    assert.equal(maint({body: "pickup", size: "mid"}), 340);
  });
  it("adjustments: premium ×1.7, diesel ×1.15, hybrid ×0.9, over 3 l ×1.2", () => {
    assert.equal(maint({name: "BMW 320i"}), Math.round(220 * 1.7));
    assert.equal(maint({name: "Land Rover Discovery Sport", body: "suv", size: "mid"}), Math.round(320 * 1.7));
    assert.equal(maint({fuel: "diesel"}), Math.round(220 * 1.15));
    assert.equal(maint({fuel: "hybrid"}), Math.round(220 * 0.9));
    assert.equal(maint({fuel: "phev"}), Math.round(220 * 0.9));
    assert.equal(maint({cc: 3500}), Math.round(220 * 1.2));
    assert.equal(maint({fuel: "diesel", cc: 3500, name: "Mercedes GLE 350d", body: "suv", size: "mid"}), Math.round(320 * 1.7 * 1.15 * 1.2));
  });
  it("a brand counts as premium only as a whole word", () => assert.equal(maint({name: "BMWish 1.6"}), 220));
  it("EV: cheaper servicing, premium ×1.4", () => {
    assert.equal(maint({fuel: "ev"}), 120);
    assert.equal(maint({fuel: "ev", name: "BMW i3"}), Math.round(120 * 1.4));
    assert.equal(maint({fuel: "ev", cc: 5000}), 120);
  });
  it("dealer ×1.6, do-it-yourself ×0.6", () => {
    close(maint({}, {svcMode: 1}), 220 * 1.6, "dealer");
    close(maint({}, {svcMode: 2}), 220 * 0.6, "yourself");
  });
});

describe("tyres", () => {
  const tires = (o, s = {}, km) => calc(o, s, km).tires;
  it("a set × km/45,000 + two seasonal changes", () => close(tires({}), 265 * 15000 / 45000 + 44, "compact car"));
  it("tyres age even without mileage: a set lasts 7 years (two sets)", () => close(tires({}, {km: 0}), 265 * 2 / 7 + 44, "0 km"));
  it("EV: a set +15%, lasts 35,000 km", () => close(tires({fuel: "ev"}), 265 * 1.15 * 15000 / 35000 + 44, "EV"));
  it("with a showroom price from $60,000 the wheels are a size bigger", () => {
    close(tires({newPrice: 60000}), 355 * 15000 / 45000 + 50, "compact at $60,000");
    close(tires({newPrice: 59999}), 265 * 15000 / 45000 + 44, "compact at $59,999");
  });
  it("crossovers and pickups: their own sizes", () => {
    close(tires({body: "suv", size: "compact"}), 380 * 15000 / 45000 + 60, "compact crossover");
    close(tires({body: "pickup", size: "compact"}), 470 * 15000 / 45000 + 60, "compact pickup");
    close(tires({body: "pickup", size: "large"}), 665 * 15000 / 45000 + 80, "large pickup");
  });
});

describe("unplanned repairs", () => {
  it("grow by $45 every year, × 0.85", () => close(calc({}).rep, (300 + 345 + 390) * 0.85 / 3, "3 years"));
  it("grow by $39 for electric cars, × 1.6 for premium brands", () => {
    close(calc({fuel: "ev", cons: 16}).rep, (300 + 339 + 378) * 0.85 / 3, "EV");
    close(calc({name: "BMW 320"}).rep, (300 + 372 + 444) * 0.85 / 3, "premium");
  });
  it("no growth in the first year", () => close(calc({}, {years: 1}).rep, 300 * 0.85, "1 year"));
  it("mileage: 80% of repairs depends on kilometres, 20% on time", () => {
    close(calc({}, {years: 1, km: 30000}).rep, 300 * 0.85 * 1.8, "30,000 km");
    close(calc({}, {years: 1, km: 0}).rep, 300 * 0.85 * 0.2, "0 km");
  });
  it("more mileage also makes repairs grow faster every year", () => {
    close(calc({}, {years: 2, km: 30000}).rep, (300 + 300 + 45 * 1.8) * 0.85 * 1.8 / 2, "30,000 km, 2 years");
    close(calc({}, {years: 2, km: 0}).rep, (300 + 300 + 45 * 0.2) * 0.85 * 0.2 / 2, "0 km, 2 years");
  });
  it("dealer ×1.3, yourself ×0.8", () => {
    close(calc({}, {years: 1, svcMode: 1}).rep, 300 * 0.85 * 1.3, "dealer");
    close(calc({}, {years: 1, svcMode: 2}).rep, 300 * 0.85 * 0.8, "yourself");
  });
  it("no upper limit: they may cost more than the car", () => {
    close(calc({value: 1000, rep: 600}, {years: 1}).rep, 600 * 0.85, "cheap car");
    close(calc({value: 1000, rep: 600}, {years: 1, km: 150000}).rep, 600 * 0.85 * 8.2, "150,000 km");
  });
  it("upkeep = servicing + tyres + repairs + LPG kit", () => {
    const r = calc({}, {gbo: 1});
    close(r.svc, r.maint + r.tires + r.rep + r.gboSvc, "sum");
  });
});

describe("depreciation", () => {
  it("1 year: 10% of the price", () => {
    const r = calc({}, {years: 1});
    close(r.endValue, 9000, "final price"); close(r.depYr, 1000, "per year");
  });
  it("slows down by 0.3 p.p. every year", () => {
    const r = calc({});
    close(r.endValue, 10000 * 0.9 * 0.903 * 0.906, "after 3 years");
    close(r.depYr, (10000 - 10000 * 0.9 * 0.903 * 0.906) / 3, "per year");
  });
  it("no less than 5% per year", () => {
    const rates = [0.06, 0.057, 0.054, 0.051, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05];
    close(calc({dep: 6}, {years: 10}).endValue, rates.reduce((v, d) => v * (1 - d), 10000), "10 years, 6%");
  });
  it("never below $400; a car cheaper than that keeps its price", () => {
    const old = calc({value: 1000, dep: 15}, {years: 10, km: 100000});
    assert.equal(old.endValue, 400);
    assert.equal(calc({value: 300}, {years: 10}).endValue, 300);
    close(old.cash.at(-1) - old.back, old.total * old.N, "money and total agree");
  });
  it("a car that loses value slower than 5% loses it evenly", () => close(calc({dep: 4}, {years: 10}).endValue, 10000 * Math.pow(0.96, 10), "4% × 10 years"));
  it("more mileage: +2 p.p. per every 10,000 km over 15,000; less: −1 p.p.", () => {
    close(calc({}, {km: 25000}).d0, 12, "25,000 km");
    close(calc({}, {km: 45000}).d0, 16, "45,000 km: +6 p.p.");
    close(calc({}, {km: 5000}).d0, 9, "5,000 km");
  });
  it("no more than 60% and no less than 0% per year", () => {
    close(calc({dep: 70}).d0, 60, "70%");
    close(calc({dep: 0.5}, {km: 0}).d0, 0, "0 km");
  });
  it("part of a year: 0.5 years", () => {
    const r = calc({}, {years: 0.5}), end = 10000 * Math.sqrt(0.9);
    close(r.endValue, end, "final price"); close(r.depYr, (10000 - end) / 0.5, "per year");
  });
  it("0 years counts as 1 year", () => {
    const a = calc({}, {years: 0}), b = calc({}, {years: 1});
    assert.equal(a.N, 1); close(a.total, b.total, "total");
  });
  it("new from the showroom: at least −16% in the first year", () => {
    const o = {year: NOW, value: 30000, newPrice: 30000};
    close(calc(o, {years: 1}).endValue, 30000 * 0.84, "first year");
    close(calc(o, {years: 2}).endValue, 30000 * 0.84 * 0.903, "second year as usual");
    close(calc(Object.assign({}, o, {dep: 20}), {years: 1}).endValue, 30000 * 0.8, "its own depreciation is over 16%");
  });
  it("a current-year car from a listing (no showroom price) is used (audit 18.12, item 2.2)", () => {
    close(calc({year: NOW, value: 30000, newPrice: 0}, {years: 1}).endValue, 27000, "without −16%");
  });
  it("year not given: age 0, but not new without a showroom price", () => close(calc({year: 0}, {years: 1}).endValue, 9000, "without a year"));
});

describe("lost income from the money", () => {
  it("4.5% of the car's average value per year", () => close(calc({}, {years: 1}).opp, (10000 + 9000) / 2 * 0.045, "1 year"));
  it("over several years, the average", () => {
    const v = [10000, 9000, 9000 * 0.903, 9000 * 0.903 * 0.906];
    close(calc({}).opp, [0, 1, 2].map(t => (v[t] + v[t + 1]) / 2 * 0.045).reduce((a, b) => a + b) / 3, "3 years");
  });
  it("a 0% rate gives zero", () => assert.equal(calc({}, {rate: 0}).opp, 0));
});

describe("one-off costs", () => {
  it("used: $500 at purchase + 3% at sale, divided by the years", () => {
    const r = calc({});
    close(r.swap, 500, "purchase"); close(r.sell, 0.03 * r.endValue, "sale");
    close(r.extra, (500 + 0.03 * r.endValue) / 3, "per year");
  });
  it("EV and plug-in hybrid: $1,000 (with home charging)", () => {
    assert.equal(calc({fuel: "ev"}).swap, 1000);
    assert.equal(calc({fuel: "phev", consE: 18, evShare: 50}).swap, 1000);
    assert.equal(calc({fuel: "hybrid"}).swap, 500);
  });
  it("without selling costs", () => assert.equal(calc({}, {sellPct: 0}).sell, 0));
  it("pension levy for a new car: 3% / 4% / 5% of the price without VAT at thresholds of 165 and 290 subsistence minimums", () => {
    const levy = v => calc({year: NOW, value: v, newPrice: v}).levy;
    // $12 000 / 1.2 = $10 000 = 453 300 UAH ≤ 549 120 → 3%
    close(levy(12000), 300, "3%");
    // $18 000 / 1.2 = $15 000 = 679 950 UAH ≤ 965 120 → 4%
    close(levy(18000), 600, "4%");
    // $30 000 / 1.2 = $25 000 = 1 133 250 UAH → 5%
    close(levy(30000), 1250, "5%");
    close(calc({year: NOW, value: 30000, newPrice: 30000}).swap, 500 + 1250, "the levy in one-off costs");
  });
  it("pension levy: the threshold is inclusive", () => {
    const v = 549120 / UAH * 1.2;
    close(calc({year: NOW, value: v, newPrice: v}).levy, v / 1.2 * 0.03, "exactly 165 SM");
  });
  it("no pension levy: EV, used, current year from a listing", () => {
    assert.equal(calc({fuel: "ev", year: NOW, value: 30000, newPrice: 30000}).levy, 0);
    assert.equal(calc({value: 30000, newPrice: 30000}).levy, 0);
    assert.equal(calc({year: NOW, value: 30000}).levy, 0);
  });
  it("a plug-in hybrid pays the pension levy", () => assert.ok(calc({fuel: "phev", consE: 18, evShare: 50, year: NOW, value: 30000, newPrice: 30000}).levy > 0));
});

describe("luxury tax", () => {
  it("while the car is not older than the list limit", () => {
    const r = calc({year: NOW - 3, luxAge: 5});
    close(r.tax, 552, "every year"); assert.equal(r.luxury, true);
  });
  it("disappears when the car gets older than the limit", () => close(calc({year: NOW - 3, luxAge: 5}, {years: 5}).tax, 552 * 3 / 5, "3 of 5 years"));
  it("older than the limit, no tax", () => {
    const r = calc({year: NOW - 6, luxAge: 5});
    assert.equal(r.tax, 0); assert.equal(r.luxury, false);
  });
  it("not on the list, no tax", () => assert.equal(calc({year: NOW, luxAge: 0, value: 200000}).tax, 0));
  it("part of a year", () => close(calc({year: NOW - 1, luxAge: 5}, {years: 0.5}).tax, 552, "half a year"));
  it("goes into fees", () => close(calc({year: NOW - 1, luxAge: 5}).fees, 68 + 552 + 300, "fees"));
});

describe("the total and what it is made of", () => {
  it("made-up car: $4,336 per year", () => {
    const r = calc({});
    // energy 1816.50 + servicing 645.58 + fees 368 + depreciation 878.98 + money 387.13 + one-off 240.30
    close(r.energy, 1816.5, "fuel"); close(r.svc, 220 + 132.3333 + 293.25, "servicing, tyres, repairs", 0.001); close(r.fees, 368, "fees");
    close(r.total, 4336.49, "total");
  });
  it("total = fuel + other + depreciation + income + one-off", () => {
    for (const s of [{}, {years: 7, km: 30000, kasko: 2, gbo: 2}, {years: 0.5, km: 0}]){
      const r = calc({year: NOW - 1, luxAge: 5}, s);
      close(r.total, r.energy + r.other + r.depYr + r.opp + r.extra, JSON.stringify(s));
      close(r.other, r.svc + r.fees, "other = upkeep + fees");
      close(r.running, r.energy + r.other, "running costs");
    }
  });
  it("cost per kilometre", () => {
    const r = calc({});
    close(r.perKm, r.total / 15000, "$ per km", 1e-9);
  });
});

describe("the chart and money by period", () => {
  it("the 10-year chart starts with one-off costs and only grows", () => {
    const r = calc({});
    assert.equal(r.cum.length, 11); assert.equal(r.cum[0], r.swap);
    for (let i = 1; i < r.cum.length; i++) assert.ok(r.cum[i] > r.cum[i - 1], `year ${i}`);
  });
  it("the chart in year N = the total per year × N", () => {
    for (const years of [1, 3, 5, 10]){
      const r = calc({year: NOW - 2, luxAge: 4}, {years, kasko: 2});
      close(r.cum[years], r.total * years, `${years} y.`, 0.5);
    }
  });
  it("money: start = price + one-off; end minus what selling returns = total × years", () => {
    const r = calc({}, {years: 2.5});
    assert.deepEqual([...r.cashT], [0, 1, 2, 2.5]);
    assert.equal(r.cash[0], 10000 + 500);
    close(r.cash[r.cash.length - 1] - r.back, r.total * 2.5, "adds up", 0.5);
    close(r.back, r.endValue - r.sell, "returned");
  });
});

describe("amounts from laws (defaults.json → law)", () => {
  it("pension levy thresholds = 165 and 290 subsistence minimums of 2026", () => assert.deepEqual([...m.sh.pensionUah], [165 * 3328, 290 * 3328]));
  it("the luxury tax in dollars at the rate", () => assert.equal(m.sh.luxTax, Math.round(25000 / UAH)));
  it("the list threshold: 375 minimum wages of the list year", () => assert.equal(m.sh.luxMin, Math.round(375 * 8647 / UAH / 100) * 100));
  it("from 1 January the new year's row is used", () => {
    const m27 = loadModel({defaults: readJson("tests/fixtures/defaults-2026-12-16.json"), csv: readText("tests/fixtures/reference-cars.csv"), today: "2027-01-01"});
    assert.deepEqual([...m27.sh.pensionUah], [165 * 3691, 290 * 3691]);
    assert.equal(m27.nowYear(), 2026, "car age is counted from the price year, not from the calendar");
  });
  it("a year without its own row takes the nearest earlier one", () => {
    const m29 = loadModel({defaults: readJson("tests/fixtures/defaults-2026-12-16.json"), csv: readText("tests/fixtures/reference-cars.csv"), today: "2029-06-01"});
    assert.deepEqual([...m29.sh.pensionUah], [165 * 3691, 290 * 3691]);
  });
  it("the reference year for age comes from the updated field", () => {
    const d = readJson("tests/fixtures/defaults-2026-12-16.json"); d.updated = "2027-01-15";
    const m2 = loadModel({defaults: d, csv: readText("tests/fixtures/reference-cars.csv"), today: "2027-01-15"});
    assert.equal(m2.nowYear(), 2027);
    // a 2026 showroom car is a year old now: no levy and no −16% first year
    const c = m2.car({year: 2026, value: 30000, newPrice: 30000});
    assert.equal(m2.calc(c).levy, 0);
  });
});
