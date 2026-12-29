// The whole catalog on live data (cars.csv + defaults.json): every car with many settings gives no NaN and no negative sums,
// the parts add up to the total, and each setting moves the total the right way for every car. A failure here is more often
// an error in the data than in a formula.
import type { Car, Fuel, Settings, Tariffs } from "../src/js/types.ts";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { openCatalog } from "../scripts/lib/site.ts";
import { BRAND_COUNTRY, COUNTRIES } from "../src/js/data/brands.ts";
import {
  CASCO,
  cashFlow,
  type Cost,
  COST_PARTS,
  costTerms,
  LPG,
  luxuryTax,
  ownershipCost,
  SERVICE
} from "../src/js/logic/cost.ts";
import { sum } from "../src/js/logic/numbers.ts";
import { carById, defaults, state } from "../src/js/store.ts";

openCatalog();
const { cars } = state;
const NOW = defaults.tariffs.year;
const EXAMPLES = 5;

type Changes = Partial<Settings & Tariffs>;
const termsWith = (changes: Changes) => costTerms({ ...defaults.settings, ...changes }, defaults.tariffs);
const isNear = (a: number, b: number, tolerance: number) => Math.abs(a - b) <= tolerance;

/** Fails with a few examples when the test is false for some car. describeCar adds the numbers to an example. */
function forEveryCar(isRight: (car: Car) => boolean, describeCar: (car: Car) => string | number = () => "") {
  const wrong = cars.filter((car) => !isRight(car));
  const examples = wrong.slice(0, EXAMPLES).map((car) => `${car.id} ${describeCar(car)}`);
  assert.equal(wrong.length, 0, `${wrong.length} cars, e.g. ${examples.join(", ")}`);
}

describe("input data the cost is calculated from", () => {
  it("the catalog loaded", () => assert.ok(cars.length > 10000, `only ${cars.length} cars`));
  it("price is above 0", () => forEveryCar(({ price }) => price > 0));
  it("fuel or electricity consumption is above 0", () => forEveryCar(({ use }) => use > 0));
  it("a car with an engine has its size", () => forEveryCar(({ fuel, engineCc }) => fuel === "ev" || engineCc > 0));
  it("every brand has a country", () => forEveryCar(({ brand }) => BRAND_COUNTRY[brand] in COUNTRIES));
  it("plug-in hybrids have electricity consumption and a share of driving on it", () =>
    forEveryCar(
      ({ fuel, electricUse, electricShare }) =>
        fuel !== "phev" || (electricUse > 0 && electricShare > 0 && electricShare <= 100)
    ));
  it("depreciation is 0 to 30% per year", () =>
    forEveryCar(
      ({ depreciation }) => depreciation > 0 && depreciation <= 30,
      ({ depreciation }) => depreciation
    ));
  it("model year is not in the future", () =>
    forEveryCar(
      ({ year }) => year > 1900 && year <= NOW,
      ({ year }) => year
    ));
  it("showroom price is not below the current price (except rare ones)", () => {
    // collectors' cars may cost more than new; more than a handful means a units or column mix-up
    const pricier = cars.filter(({ price, newPrice }) => newPrice > 0 && price > newPrice * 1.5);
    assert.ok(pricier.length <= 50, `${pricier.length} cars cost 1.5 times their showroom price`);
  });
});

describe("every car with different settings", () => {
  const SETTINGS: Changes[] = [
    {},
    { km: 0 },
    { km: 60000 },
    { years: 1 },
    { years: 0.5 },
    { years: 10 },
    { kasko: CASCO.full },
    { gbo: LPG.toInstall },
    { homeShare: 0 },
    { phevEl: 0 },
    { phevEl: 100 },
    { svcMode: SERVICE.dealer },
    { svcMode: SERVICE.self },
    { cityShare: 100 },
    { cityShare: 0 },
    { night: 0 },
    { depositPct: 0 },
    { sellingPct: 0 }
  ];
  for (const changes of SETTINGS) {
    const terms = termsWith(changes);
    it(`${JSON.stringify(changes)}: no NaN, no negative sums, and the parts add up`, () =>
      forEveryCar((car) => {
        const cost = ownershipCost(car, terms);
        const parts = COST_PARTS.map((part) => cost[part]);
        const isValid = [...parts, cost.total, cost.endValue].every((value) => Number.isFinite(value) && value >= 0);
        return (
          isValid &&
          isNear(sum(parts), cost.total, 0.01) &&
          isNear(cashFlow(car, terms).net, cost.total * terms.years, 1)
        );
      }));
  }
  it("the usual total is $1,500 to $80,000 per year", () => {
    const total = (car: Car) => ownershipCost(car, termsWith({})).total;
    forEveryCar(
      (car) => total(car) >= 1500 && total(car) <= 80000,
      (car) => `$${Math.round(total(car))}`
    );
  });
});

describe("direction of each setting's effect (for every car)", () => {
  type Field = Exclude<keyof Cost, "perKm">;
  /** Two values of the field with two settings. */
  type Test = (before: number, after: number, car: Car) => boolean;

  function compare(before: Changes, after: Changes, field: Field, isRight: Test) {
    const [a, b] = [termsWith(before), termsWith(after)];
    const valuesOf = (car: Car): [number, number] => [ownershipCost(car, a)[field], ownershipCost(car, b)[field]];
    forEveryCar(
      (car) => isRight(...valuesOf(car), car),
      (car) => valuesOf(car).map(Math.round).join(" → ")
    );
  }
  const grows = (before: number, after: number) => after > before;
  /** The fuels listed move as the test says, the others stay the same. */
  const onlyFor =
    (fuels: Fuel[], isRight: (before: number, after: number) => boolean): Test =>
    (before, after, car) =>
      fuels.includes(car.fuel) ? isRight(before, after) : after === before;

  it("more mileage costs more", () => compare({ km: 10000 }, { km: 20000 }, "total", grows));
  it("longer ownership means fewer one-off costs per year", () => compare({ years: 6 }, { years: 2 }, "oneOff", grows));
  it("a higher deposit rate means more lost income", () =>
    compare({ depositPct: 3 }, { depositPct: 8 }, "lostIncome", grows));
  it("comprehensive insurance adds costs", () => {
    compare({ kasko: CASCO.none }, { kasko: CASCO.mini }, "total", grows);
    compare({ kasko: CASCO.none }, { kasko: CASCO.full }, "total", grows);
  });
  // no part of the cost may get cheaper with more kilometres, from a car that stands still to a huge distance (the selling
  // loss does: it is a share of the car's value, which falls)
  const KILOMETRES = [0, 5000, 15000, 40000, 100000, 250000];
  for (const [i, km] of KILOMETRES.slice(1).entries()) {
    it(`${km} km a year costs no less than ${KILOMETRES[i]}, part by part`, () => {
      for (const field of ["energy", "servicing", "tyres", "repairs", "depreciation", "total"] as const)
        compare({ km: KILOMETRES[i] }, { km }, field, (before, after) => after >= before - 0.01);
    });
  }
  it("servicing: yourself < independent garage < dealer", () => {
    compare({ svcMode: SERVICE.self }, { svcMode: SERVICE.garage }, "servicing", grows);
    compare({ svcMode: SERVICE.garage }, { svcMode: SERVICE.dealer }, "servicing", grows);
  });
  it("pricier petrol: more for petrol cars, hybrids and plug-in hybrids", () =>
    compare({}, { fuelPrice: 2.5 }, "energy", onlyFor(["petrol", "hybrid", "phev"], grows)));
  it("pricier electricity: more for electric cars and plug-in hybrids", () =>
    compare({}, { elecPrice: 0.2 }, "energy", onlyFor(["ev", "phev"], grows)));
  it("less home charging: more for electric cars and plug-in hybrids", () =>
    compare({ homeShare: 90 }, { homeShare: 20 }, "energy", onlyFor(["ev", "phev"], grows)));
  it("city instead of highway: combustion costs more, hybrids and electric cars less", () =>
    compare({ cityShare: 0 }, { cityShare: 100 }, "energy", (highway, city, { fuel }) =>
      ["petrol", "diesel", "lpg"].includes(fuel) ? city > highway : city < highway
    ));
  it("without an LPG kit fuel is dearer for petrol cars only", () =>
    compare({ gbo: LPG.installed }, { gbo: LPG.none }, "energy", onlyFor(["petrol"], grows)));
  it("the pension levy only for new cars with an engine", () =>
    forEveryCar((car) => {
      const isNew = car.year === NOW && car.newPrice > 0;
      return ownershipCost(car, termsWith({})).pensionLevy > 0 === (isNew && car.fuel !== "ev");
    }));
  it("the luxury tax only for cars on the list while they are not older than its limit", () =>
    forEveryCar((car) => {
      const isOnList = car.luxTaxMaxAge > 0 && NOW - car.year <= car.luxTaxMaxAge;
      return luxuryTax(car, NOW - car.year, termsWith({})) > 0 === isOnList;
    }));
});

describe("a well-known car on live data", () => {
  // when it moves by more than 1%, look why: a formula, the prices in defaults.json or the car's data;
  // update the number together with a deliberate change
  const EXPECTED = { "qashqai-23": 6506 };
  for (const [id, expected] of Object.entries(EXPECTED)) {
    it(id, () => {
      const { total } = ownershipCost(carById(id)!, termsWith({}));
      assert.ok(isNear(total, expected, expected * 0.01), `$${Math.round(total)} a year instead of ≈$${expected}`);
    });
  }
});
