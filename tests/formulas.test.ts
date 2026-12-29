// The formulas of logic/cost.ts: a made-up car with simple numbers, expected values worked out by hand.
// Inputs are frozen (tests/fixtures/defaults-2026-12-16.json), so the tests do not depend on price updates or the calendar.
// A failure means that a formula changed: if it is deliberate, fix the expectation here and the «Як ми рахуємо» text.
import type { Car, DefaultsFile, Settings, Tariffs } from "../src/js/types.ts";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readDefaults } from "../src/js/data/defaults.ts";
import { CASCO, cashFlow, costTerms, LPG, lpgSaving, ownershipCost, SERVICE } from "../src/js/logic/cost.ts";
import { shareCarText } from "../src/js/ui/share-text.ts";
import { changeSettings, state } from "../src/js/store.ts";
import { FROZEN_DAY, frozenDefaults, openFrozenCatalog } from "./lib/frozen.ts";

const { settings, tariffs } = readDefaults(frozenDefaults(), new Date(FROZEN_DAY));
const NOW = tariffs.year;
const UAH = tariffs.uahRate;

function close(got: number, want: number, msg: string, tol = 0.01) {
  assert.ok(Number.isFinite(got), `${msg}: got ${got}`);
  assert.ok(Math.abs(got - want) <= tol, `${msg}: got ${got}, expected ${want}`);
}

/** What the formulas read; the rest of a car does not matter here. */
const CAR = {
  brand: "Testmobile",
  name: "Testmobile 1.6",
  engine: "",
  year: NOW - 5,
  fuel: "petrol",
  body: "sedan",
  size: "compact",
  price: 10000,
  newPrice: 0,
  depreciation: 10,
  use: 7,
  electricUse: 0,
  electricShare: 0,
  repairs: 300,
  engineCc: 1598,
  range: 0,
  luxTaxMaxAge: 0,
  estimated: false
} as Car;
type CarChanges = Partial<Car>;
type Changes = Partial<Settings & Tariffs>;
const car = (changes: CarChanges = {}) => ({ ...CAR, ...changes });
const terms = (changes: Changes = {}) => costTerms({ ...settings, ...changes }, tariffs);
const calc = (carChanges: CarChanges, settingChanges: Changes = {}) =>
  ownershipCost(car(carChanges), terms(settingChanges));

describe("settings snapshot the expectations are calculated from", () => {
  it("default settings", () => {
    const s = terms();
    assert.equal(NOW, 2026);
    assert.deepEqual([s.km, s.years, s.usualKm, s.cityShare, s.homeShare, s.night], [15000, 3, 15000, 50, 60, 1]);
    assert.deepEqual(
      [s.fuelPrice, s.dieselPrice, s.lpgPrice, s.elecPrice, s.pubPrice, s.nightPriceFactor],
      [1.73, 2.01, 1.29, 0.095, 0.53, 0.5]
    );
    assert.deepEqual(
      [
        s.depositPct,
        s.buyingCost,
        s.buyingCostEv,
        s.sellingPct,
        s.parkMonth,
        s.evExtraUsePct,
        s.dieselExtraUsePct,
        s.phevRealFactor
      ],
      [4.5, 500, 1000, 3, 25, 18, 12, 0.75]
    );
  });
});

describe("fuel and charging", () => {
  it("petrol: km × l/100 km × price", () => close(calc({}).energy, (15000 * 7 * 1.73) / 100, "energy"));
  it("negative mileage counts as 0", () => {
    const r = calc({}, { km: -5000 });
    assert.equal(r.energy, 0);
    assert.equal(r.perKm, null);
  });
  it("0 km: no fuel cost, but the cost per km of fuel stays known", () => {
    const r = calc({}, { km: 0 });
    assert.equal(r.energy, 0);
    close(r.energyPerKm * 100, 7 * 1.73, "per 100 km");
  });
  it("0 km: the shared message counts 0 km, not the default mileage", () => {
    openFrozenCatalog();
    const msg = (km: number) => {
      changeSettings({ km });
      return shareCarText(state.cars[0]);
    };
    assert.match(msg(0), /при 0 км на рік/);
    assert.notEqual(msg(0).match(/≈[^≈]*?(?:місяць|рік)/)![0], msg(15000).match(/≈[^≈]*?(?:місяць|рік)/)![0]);
  });
  it("city: petrol +20% in the city, −15% on the highway, linear in between", () => {
    const base = (15000 * 7 * 1.73) / 100;
    close(calc({}, { cityShare: 100 }).energy, base * 1.2, "100% city");
    close(calc({}, { cityShare: 0 }).energy, base * 0.85, "100% highway");
    close(calc({}, { cityShare: 75 }).energy, base * 1.1, "75% city");
    close(calc({}, { cityShare: 150 }).energy, base * 1.2, "over 100% is clipped");
  });
  it("diesel: official consumption +12% (owners on AUTO.RIA)", () => {
    close(calc({ fuel: "diesel", use: 6 }).energy, (15000 * 6 * 1.12 * 2.01) / 100, "diesel from the official figure");
  });
  it("diesel estimated by class: no +12%", () => {
    close(calc({ fuel: "diesel", use: 6, estimated: true }).energy, (15000 * 6 * 2.01) / 100, "estimated diesel");
  });
  it("factory LPG (lpg): the LPG price", () =>
    close(calc({ fuel: "lpg", use: 8 }).energy, (15000 * 8 * 1.29) / 100, "lpg"));
  it("hybrid: −5% in the city, +10% on the highway", () => {
    const base = (15000 * 5 * 1.73) / 100;
    close(calc({ fuel: "hybrid", use: 5 }).energy, base, "50/50");
    close(calc({ fuel: "hybrid", use: 5 }, { cityShare: 100 }).energy, base * 0.95, "city");
    close(calc({ fuel: "hybrid", use: 5 }, { cityShare: 0 }).energy, base * 1.1, "highway");
  });
  it("EV: +18% on the official figure, average price of home (night tariff) and fast stations", () => {
    const kwh = 0.6 * 0.095 * 0.5 + 0.4 * 0.53;
    close(calc({ fuel: "ev", use: 16 }).energy, (15000 * 16 * 1.18 * kwh) / 100, "EV");
    close(
      calc({ fuel: "ev", use: 16 }, { homeShare: 100, night: 0 }).energy,
      (15000 * 16 * 1.18 * 0.095) / 100,
      "home only, day tariff"
    );
    close(
      calc({ fuel: "ev", use: 16 }, { homeShare: 0 }).energy,
      (15000 * 16 * 1.18 * 0.53) / 100,
      "fast stations only"
    );
    close(
      calc({ fuel: "ev", use: 16 }, { cityShare: 100 }).energy,
      ((15000 * 16 * 1.18 * kwh) / 100) * 0.9,
      "city −10%"
    );
    close(
      calc({ fuel: "ev", use: 16 }, { cityShare: 0 }).energy,
      ((15000 * 16 * 1.18 * kwh) / 100) * 1.2,
      "highway +20%"
    );
  });
  it("EV: no more than one full charge a night at home, the rest at fast stations", () => {
    const e: CarChanges = { fuel: "ev", use: 16, range: 220 };
    close(calc(e).energy, calc({ fuel: "ev", use: 16 }).energy, "usual mileage: no change");
    const h = (220 * 0.85 * 365) / 200000;
    close(calc(e, { km: 200000 }).energy, (200000 * 16 * 1.18 * (h * 0.0475 + (1 - h) * 0.53)) / 100, "200,000 km");
  });
  it("EVs do not depend on the petrol price", () => {
    assert.equal(calc({ fuel: "ev", use: 16 }, { fuelPrice: 5 }).energy, calc({ fuel: "ev", use: 16 }).energy);
  });
  const kwh = 0.6 * 0.095 * 0.5 + 0.4 * 0.53; // 60% at home by the night tariff, 40% at fast stations
  const phev: CarChanges = { fuel: "phev", use: 6, electricUse: 18, electricShare: 60 };
  const phevCost = (km: number, sh: number, price: number) =>
    (km * (sh * 18 * 1.18 * price + (1 - sh) * 6 * 1.73)) / 100;
  it("plug-in hybrid: electricity share × 0.75, charged where the settings say", () => {
    close(calc(phev).energy, phevCost(15000, 0.45, kwh), "PHEV");
    close(calc(phev, { homeShare: 100 }).energy, phevCost(15000, 0.45, 0.0475), "at home only");
    close(calc(phev, { homeShare: 0 }).energy, phevCost(15000, 0.45, 0.53), "at fast stations only");
  });
  it("plug-in hybrid: no more electric distance than one charge a day gives", () => {
    const c = { ...phev, range: 40 };
    close(calc(c).energy, phevCost(15000, 0.45, kwh), "usual mileage: no change");
    close(calc(c, { km: 40000 }).energy, phevCost(40000, (40 * 0.85 * 365) / 40000, kwh), "40,000 km");
  });
  it("plug-in hybrid: the electricity share set by the user is used for every car and mileage", () => {
    close(calc({ ...phev, range: 40 }, { phevEl: 80, km: 40000 }).energy, phevCost(40000, 0.8, kwh), "80%");
    close(calc(phev, { phevEl: 0 }).energy, phevCost(15000, 0, kwh), "petrol only");
  });
  it("plug-in hybrid: an electricity share over 100% is clipped", () => {
    const want = (15000 * (0.75 * 18 * 1.18 * kwh + 0.25 * 6 * 1.73)) / 100;
    close(calc({ fuel: "phev", use: 6, electricUse: 18, electricShare: 150 }).energy, want, "PHEV 150%");
  });
  it("plug-in hybrid in the city: the petrol part as a hybrid, the electric part as an EV", () => {
    const sh = 0.45;
    close(
      calc({ fuel: "phev", use: 6, electricUse: 18, electricShare: 60 }, { cityShare: 100 }).energy,
      (15000 * (sh * 18 * 0.9 * 1.18 * kwh + (1 - sh) * 6 * 0.95 * 1.73)) / 100,
      "PHEV city"
    );
  });
});

describe("LPG kit", () => {
  it("already installed: LPG, consumption +20%, kit servicing $30 per 15,000 km", () => {
    const r = calc({}, { gbo: LPG.installed });
    close(r.energy, (15000 * 7 * 1.2 * 1.29) / 100, "energy on LPG");
    close(r.lpgService, 30, "LPG kit servicing");
    assert.equal(r.buying, 500);
  });
  it("LPG kit servicing grows with mileage", () =>
    close(calc({}, { gbo: LPG.installed, km: 30000 }).lpgService, 60, "30,000 km"));
  it("will install: $550 once, in one-off costs", () => {
    close(calc({}, { gbo: LPG.toInstall }).buying, 500 + 550, "one-off at purchase");
  });
  it("will install on direct injection (TSI, TFSI, GDI…): $1,100", () => {
    assert.equal(calc({ name: "Skoda Octavia 1.4 TSI" }, { gbo: LPG.toInstall }).buying, 500 + 1100);
    assert.equal(calc({ engine: "2.0 TFSI" }, { gbo: LPG.toInstall }).buying, 500 + 1100);
    assert.equal(calc({ name: "Hyundai Tucson 1.6 T-GDI" }, { gbo: LPG.toInstall }).buying, 500 + 1100);
  });
  for (const fuel of ["diesel", "hybrid", "phev", "ev", "lpg"] as const) {
    it(`for ${fuel} an LPG kit changes nothing`, () => {
      const o = { fuel, electricUse: 18, electricShare: 50 };
      assert.equal(calc(o, { gbo: LPG.toInstall }).total, calc(o).total);
    });
  }
  it("what the kit saves: cheaper fuel less its servicing, and the years it takes to pay back", () => {
    const saving = lpgSaving(car(), terms({ gbo: LPG.toInstall }));
    const fuel = (15000 * 7 * (1.73 - 1.2 * 1.29)) / 100;
    close(saving.fuel, fuel, "fuel");
    close(saving.perYear, fuel - 30, "per year");
    close(saving.total, (fuel - 30) * 3 - 550, "over 3 years");
    close(saving.paybackYears, 550 / (fuel - 30), "payback");
  });
});

describe("insurance (compulsory by displacement) and comprehensive", () => {
  const ins = (o: CarChanges) => calc(o).insurance;
  it("displacement bands: up to 1.6 l, up to 2 l, up to 3 l, more", () => {
    assert.equal(ins({ engineCc: 1600 }), Math.round(3100 / UAH));
    assert.equal(ins({ engineCc: 1601 }), Math.round(3500 / UAH));
    assert.equal(ins({ engineCc: 2000 }), Math.round(3500 / UAH));
    assert.equal(ins({ engineCc: 2001 }), Math.round(3600 / UAH));
    assert.equal(ins({ engineCc: 3000 }), Math.round(3600 / UAH));
    assert.equal(ins({ engineCc: 3001 }), Math.round(5100 / UAH));
  });
  it("EV: its own price, displacement does not matter", () =>
    assert.equal(ins({ fuel: "ev", engineCc: 0 }), Math.round(3100 / UAH)));
  it("mini comprehensive: $200 per year", () => close(calc({}, { kasko: CASCO.mini }).casco, 200, "mini"));
  it("full comprehensive: 3% of the car's average value for each year", () => {
    const v = [10000, 9000, 9000 * 0.9, 9000 * 0.9 * 0.9];
    const want = [0, 1, 2].map((t) => ((v[t] + v[t + 1]) / 2) * 0.03).reduce((a, b) => a + b) / 3;
    close(calc({}, { kasko: CASCO.full }).casco, want, "full");
  });
  it("fees = compulsory insurance + comprehensive + tax + parking", () => {
    const r = calc({}, { kasko: CASCO.mini });
    close(r.fees, 68 + 200 + 0 + 25 * 12, "fees");
  });
  it("parking: $ per month × 12", () => close(calc({}, { parkMonth: 0 }).fees, 68, "without parking"));
});

describe("servicing", () => {
  const servicing = (o: CarChanges, s: Changes = {}) => calc(o, s).servicing;
  it("by class at 15,000 km: compact petrol $220", () => assert.equal(servicing({}), 220));
  it("half from time, half from mileage", () => {
    close(servicing({}, { km: 30000 }), 330, "30,000 km");
    close(servicing({}, { km: 0 }), 110, "0 km");
  });
  it("classes: small, mid, large; a crossover one class up; a pickup as an off-roader", () => {
    assert.equal(servicing({ size: "small" }), 180);
    assert.equal(servicing({ size: "mid" }), 260);
    assert.equal(servicing({ size: "large" }), 320);
    assert.equal(servicing({ body: "suv", size: "compact" }), 260);
    assert.equal(servicing({ body: "pickup", size: "mid" }), 340);
  });
  it("adjustments: premium ×1.7, diesel ×1.15, hybrid ×0.9, over 3 l ×1.2", () => {
    assert.equal(servicing({ brand: "BMW", name: "BMW 320i" }), Math.round(220 * 1.7));
    assert.equal(
      servicing({ brand: "Land Rover", name: "Land Rover Discovery Sport", body: "suv", size: "mid" }),
      Math.round(320 * 1.7)
    );
    assert.equal(servicing({ fuel: "diesel" }), Math.round(220 * 1.15));
    assert.equal(servicing({ fuel: "hybrid" }), Math.round(220 * 0.9));
    assert.equal(servicing({ fuel: "phev" }), Math.round(220 * 0.9));
    assert.equal(servicing({ engineCc: 3500 }), Math.round(220 * 1.2));
    assert.equal(
      servicing({
        fuel: "diesel",
        engineCc: 3500,
        brand: "Mercedes",
        name: "Mercedes GLE 350d",
        body: "suv",
        size: "mid"
      }),
      Math.round(320 * 1.7 * 1.15 * 1.2)
    );
  });
  it("EV: cheaper servicing, premium ×1.4", () => {
    assert.equal(servicing({ fuel: "ev" }), 120);
    assert.equal(servicing({ fuel: "ev", brand: "BMW", name: "BMW i3" }), Math.round(120 * 1.4));
    assert.equal(servicing({ fuel: "ev", engineCc: 5000 }), 120);
  });
  it("dealer ×1.6, do-it-yourself ×0.6", () => {
    close(servicing({}, { svcMode: SERVICE.dealer }), 220 * 1.6, "dealer");
    close(servicing({}, { svcMode: SERVICE.self }), 220 * 0.6, "yourself");
  });
});

describe("tyres", () => {
  const tyres = (o: CarChanges, s: Changes = {}) => calc(o, s).tyres;
  it("a set × km/45,000 + two seasonal changes", () => close(tyres({}), (265 * 15000) / 45000 + 44, "compact car"));
  it("tyres age even without mileage: a set lasts 7 years (two sets)", () =>
    close(tyres({}, { km: 0 }), (265 * 2) / 7 + 44, "0 km"));
  it("EV: a set +15%, lasts 35,000 km", () => close(tyres({ fuel: "ev" }), (265 * 1.15 * 15000) / 35000 + 44, "EV"));
  it("with a showroom price from $60,000 the wheels are a size bigger", () => {
    close(tyres({ newPrice: 60000 }), (355 * 15000) / 45000 + 50, "compact at $60,000");
    close(tyres({ newPrice: 59999 }), (265 * 15000) / 45000 + 44, "compact at $59,999");
  });
  it("crossovers and pickups: their own sizes", () => {
    close(tyres({ body: "suv", size: "compact" }), (380 * 15000) / 45000 + 60, "compact crossover");
    close(tyres({ body: "pickup", size: "compact" }), (470 * 15000) / 45000 + 60, "compact pickup");
    close(tyres({ body: "pickup", size: "large" }), (665 * 15000) / 45000 + 80, "large pickup");
  });
});

describe("unplanned repairs", () => {
  it("grow by $45 every year, × 0.85", () => close(calc({}).repairs, ((300 + 345 + 390) * 0.85) / 3, "3 years"));
  it("grow by $39 for electric cars, × 1.6 for premium brands", () => {
    close(calc({ fuel: "ev", use: 16 }).repairs, ((300 + 339 + 378) * 0.85) / 3, "EV");
    close(calc({ brand: "BMW", name: "BMW 320" }).repairs, ((300 + 372 + 444) * 0.85) / 3, "premium");
  });
  it("no growth in the first year", () => close(calc({}, { years: 1 }).repairs, 300 * 0.85, "1 year"));
  it("mileage: 80% of repairs depends on kilometres, 20% on time", () => {
    close(calc({}, { years: 1, km: 30000 }).repairs, 300 * 0.85 * 1.8, "30,000 km");
    close(calc({}, { years: 1, km: 0 }).repairs, 300 * 0.85 * 0.2, "0 km");
  });
  it("more mileage also makes repairs grow faster every year", () => {
    close(calc({}, { years: 2, km: 30000 }).repairs, ((300 + 300 + 45 * 1.8) * 0.85 * 1.8) / 2, "30,000 km, 2 years");
    close(calc({}, { years: 2, km: 0 }).repairs, ((300 + 300 + 45 * 0.2) * 0.85 * 0.2) / 2, "0 km, 2 years");
  });
  it("dealer ×1.3, yourself ×0.8", () => {
    close(calc({}, { years: 1, svcMode: SERVICE.dealer }).repairs, 300 * 0.85 * 1.3, "dealer");
    close(calc({}, { years: 1, svcMode: SERVICE.self }).repairs, 300 * 0.85 * 0.8, "yourself");
  });
  it("no upper limit: they may cost more than the car", () => {
    close(calc({ price: 1000, repairs: 600 }, { years: 1 }).repairs, 600 * 0.85, "cheap car");
    close(calc({ price: 1000, repairs: 600 }, { years: 1, km: 150000 }).repairs, 600 * 0.85 * 8.2, "150,000 km");
  });
  it("upkeep = servicing + tyres + repairs + LPG kit", () => {
    const r = calc({}, { gbo: LPG.installed });
    close(r.upkeep, r.servicing + r.tyres + r.repairs + r.lpgService, "sum");
  });
});

describe("depreciation", () => {
  it("1 year: 10% of the price", () => {
    const r = calc({}, { years: 1 });
    close(r.endValue, 9000, "final price");
    close(r.depreciation, 1000, "per year");
  });
  it("the same share of what is left every year", () => {
    const r = calc({});
    close(r.endValue, 10000 * 0.9 * 0.9 * 0.9, "after 3 years");
    close(r.depreciation, (10000 - 10000 * 0.9 * 0.9 * 0.9) / 3, "per year");
  });
  it("never below $400; a car cheaper than that keeps its price", () => {
    const old = calc({ price: 1000, depreciation: 15 }, { years: 10, km: 100000 });
    assert.equal(old.endValue, 400);
    assert.equal(calc({ price: 300 }, { years: 10 }).endValue, 300);
  });
  it("a car that loses value slower than 5% loses it evenly", () =>
    close(calc({ depreciation: 4 }, { years: 10 }).endValue, 10000 * Math.pow(0.96, 10), "4% × 10 years"));
  it("more mileage: +2 p.p. per every 10,000 km over 15,000; less: −1 p.p.", () => {
    close(calc({}, { km: 25000 }).depreciationRate * 100, 12, "25,000 km");
    close(calc({}, { km: 45000 }).depreciationRate * 100, 16, "45,000 km: +6 p.p.");
    close(calc({}, { km: 5000 }).depreciationRate * 100, 9, "5,000 km");
  });
  it("no more than 60% and no less than 0% per year", () => {
    close(calc({ depreciation: 70 }).depreciationRate * 100, 60, "70%");
    close(calc({ depreciation: 0.5 }, { km: 0 }).depreciationRate * 100, 0, "0 km");
  });
  it("part of a year: 0.5 years", () => {
    const r = calc({}, { years: 0.5 }),
      end = 10000 * Math.sqrt(0.9);
    close(r.endValue, end, "final price");
    close(r.depreciation, (10000 - end) / 0.5, "per year");
  });
  it("0 years counts as 1 year", () => {
    close(calc({}, { years: 0 }).total, calc({}, { years: 1 }).total, "total");
  });
  it("new from the showroom: at least −16% in the first year", () => {
    const o = { year: NOW, price: 30000, newPrice: 30000 };
    close(calc(o, { years: 1 }).endValue, 30000 * 0.84, "first year");
    close(calc(o, { years: 2 }).endValue, 30000 * 0.84 * 0.9, "second year as usual");
    close(
      calc(Object.assign({}, o, { depreciation: 20 }), { years: 1 }).endValue,
      30000 * 0.8,
      "its own depreciation is over 16%"
    );
  });
  it("a current-year car from a listing (no showroom price) is used", () => {
    close(calc({ year: NOW, price: 30000, newPrice: 0 }, { years: 1 }).endValue, 27000, "without −16%");
  });
});

describe("lost income from the money", () => {
  it("4.5% of the whole price in the first year", () => close(calc({}, { years: 1 }).lostIncome, 450, "1 year"));
  it("compound interest over several years, the average per year", () =>
    close(calc({}).lostIncome, (10000 * (1.045 ** 3 - 1)) / 3, "3 years"));
  it("every year loses more than the one before", () => {
    const inAll = (years: number) => calc({}, { years }).lostIncome * years;
    close(inAll(2) - inAll(1), 450 * 1.045, "second year");
    close(inAll(3) - inAll(2), 450 * 1.045 ** 2, "third year");
  });
  it("part of a year: 2.5 years", () =>
    close(calc({}, { years: 2.5 }).lostIncome, (10000 * (1.045 ** 2.5 - 1)) / 2.5, "2.5 years"));
  it("does not depend on how fast the car loses value", () =>
    assert.equal(calc({ depreciation: 20 }).lostIncome, calc({ depreciation: 5 }).lostIncome));
  it("a 0% rate gives zero", () => assert.equal(calc({}, { depositPct: 0 }).lostIncome, 0));
});

describe("one-off costs", () => {
  it("used: $500 at purchase + 3% at sale, divided by the years", () => {
    const r = calc({});
    close(r.buying, 500, "purchase");
    close(r.selling, 0.03 * r.endValue, "sale");
    close(r.oneOff, (500 + 0.03 * r.endValue) / 3, "per year");
  });
  it("EV and plug-in hybrid: $1,000 (with home charging)", () => {
    assert.equal(calc({ fuel: "ev" }).buying, 1000);
    assert.equal(calc({ fuel: "phev", electricUse: 18, electricShare: 50 }).buying, 1000);
    assert.equal(calc({ fuel: "hybrid" }).buying, 500);
  });
  it("without selling costs", () => assert.equal(calc({}, { sellingPct: 0 }).selling, 0));
  it("pension levy for a new car: 3% / 4% / 5% of the price without VAT at thresholds of 165 and 290 subsistence minimums", () => {
    const levy = (v: number) => calc({ year: NOW, price: v, newPrice: v }).pensionLevy;
    // $12 000 / 1.2 = $10 000 = 453 300 UAH ≤ 549 120 → 3%
    close(levy(12000), 300, "3%");
    // $18 000 / 1.2 = $15 000 = 679 950 UAH ≤ 965 120 → 4%
    close(levy(18000), 600, "4%");
    // $30 000 / 1.2 = $25 000 = 1 133 250 UAH → 5%
    close(levy(30000), 1250, "5%");
    close(calc({ year: NOW, price: 30000, newPrice: 30000 }).buying, 500 + 1250, "the levy in one-off costs");
  });
  it("pension levy: the threshold is inclusive", () => {
    const v = (549120 / UAH) * 1.2;
    close(calc({ year: NOW, price: v, newPrice: v }).pensionLevy, (v / 1.2) * 0.03, "exactly 165 SM");
  });
  it("no pension levy: EV, used, current year from a listing", () => {
    assert.equal(calc({ fuel: "ev", year: NOW, price: 30000, newPrice: 30000 }).pensionLevy, 0);
    assert.equal(calc({ price: 30000, newPrice: 30000 }).pensionLevy, 0);
    assert.equal(calc({ year: NOW, price: 30000 }).pensionLevy, 0);
  });
  it("a plug-in hybrid pays the pension levy", () =>
    assert.ok(
      calc({ fuel: "phev", electricUse: 18, electricShare: 50, year: NOW, price: 30000, newPrice: 30000 }).pensionLevy >
        0
    ));
});

describe("luxury tax", () => {
  it("while the car is not older than the list limit", () => {
    const r = calc({ year: NOW - 3, luxTaxMaxAge: 5 });
    close(r.luxuryTax, 552, "every year");
  });
  it("disappears when the car gets older than the limit", () =>
    close(calc({ year: NOW - 3, luxTaxMaxAge: 5 }, { years: 5 }).luxuryTax, (552 * 3) / 5, "3 of 5 years"));
  it("older than the limit, no tax", () => {
    const r = calc({ year: NOW - 6, luxTaxMaxAge: 5 });
    assert.equal(r.luxuryTax, 0);
  });
  it("not on the list, no tax", () => assert.equal(calc({ year: NOW, luxTaxMaxAge: 0, price: 200000 }).luxuryTax, 0));
  it("part of a year", () =>
    close(calc({ year: NOW - 1, luxTaxMaxAge: 5 }, { years: 0.5 }).luxuryTax, 552, "half a year"));
  it("goes into fees", () => close(calc({ year: NOW - 1, luxTaxMaxAge: 5 }).fees, 68 + 552 + 300, "fees"));
});

describe("the total and what it is made of", () => {
  it("made-up car: $4,444 per year", () => {
    const r = calc({});
    // energy 1816.50 + servicing 645.58 + fees 368 + depreciation 903.33 + money 470.55 + one-off 239.57
    close(r.energy, 1816.5, "fuel");
    close(r.upkeep, 220 + 132.3333 + 293.25, "servicing, tyres, repairs", 0.001);
    close(r.fees, 368, "fees");
    close(r.total, 4443.54, "total");
  });
  it("total = the sum of its six parts", () => {
    for (const s of [{}, { years: 7, km: 30000, kasko: CASCO.full, gbo: LPG.toInstall }, { years: 0.5, km: 0 }]) {
      const r = calc({ year: NOW - 1, luxTaxMaxAge: 5 }, s);
      close(r.total, r.energy + r.upkeep + r.fees + r.depreciation + r.lostIncome + r.oneOff, JSON.stringify(s));
    }
  });
  it("cost per kilometre", () => {
    const r = calc({});
    close(r.perKm!, r.total / 15000, "$ per km", 1e-9);
  });
});

describe("money by period", () => {
  it("start = price + one-off; end minus what selling returns = total × years", () => {
    const { total, endValue, selling } = calc({}, { years: 2.5 });
    const { years, spent, back, net } = cashFlow(car(), terms({ years: 2.5 }));
    assert.deepEqual(years, [0, 1, 2, 2.5]);
    assert.equal(spent[0], 10000 + 500);
    close(back, endValue - selling, "returned");
    close(net, spent.at(-1)! - back, "net");
    close(net, total * 2.5, "adds up");
  });
});

describe("amounts from laws (defaults.json → law)", () => {
  const readOn = (day: string, changes: Partial<DefaultsFile> = {}) =>
    readDefaults({ ...frozenDefaults(), ...changes }, new Date(day)).tariffs;
  it("pension levy thresholds = 165 and 290 subsistence minimums of 2026", () =>
    assert.deepEqual(tariffs.pensionUah, [165 * 3328, 290 * 3328]));
  it("the luxury tax in dollars at the rate", () => assert.equal(tariffs.luxTax, Math.round(25000 / UAH)));
  it("from 1 January the new year's row is used", () => {
    const { pensionUah, year } = readOn("2027-01-01");
    assert.deepEqual(pensionUah, [165 * 3691, 290 * 3691]);
    assert.equal(year, 2026, "car age is counted from the price year, not from the calendar");
  });
  it("a year without its own row takes the nearest earlier one", () =>
    assert.deepEqual(readOn("2029-06-01").pensionUah, [165 * 3691, 290 * 3691]));
  it("the reference year for age comes from the updated field", () => {
    const later = readOn("2027-01-15", { updated: "2027-01-15" });
    assert.equal(later.year, 2027);
    // a showroom car of 2026 is a year old now: no levy
    const oldNew = car({ year: 2026, price: 30000, newPrice: 30000 });
    assert.equal(ownershipCost(oldNew, costTerms(settings, later)).pensionLevy, 0);
  });
});
