// The reference cars counted for a few drivers: shared by tests/reference.test.ts and tests/update-reference.ts.
import type { Car, Settings } from "../../src/js/types.ts";
import { type Cost, costTerms, ownershipCost } from "../../src/js/logic/cost.ts";
import { roundTo } from "../../src/js/ui/text.ts";
import { defaults, state } from "../../src/js/store.ts";
import { fullName } from "../../src/js/ui/names.ts";
import { openFrozenCatalog } from "./frozen.ts";

export const REFERENCE = "tests/fixtures/reference-expected.json";

/** Drivers with different habits: what each changes in the usual settings. */
export const DRIVERS: Record<string, Partial<Settings>> = {
  default: {},
  "taxi: 40,000 km, 5 years, city, installing LPG, self-service": {
    km: 40000,
    years: 5,
    cityShare: 80,
    gbo: 2,
    svcMode: 2
  },
  "careful: 8,000 km, 10 years, highway, dealer, full comprehensive, home by day": {
    km: 8000,
    years: 10,
    cityShare: 20,
    svcMode: 1,
    kasko: 2,
    homeShare: 100,
    night: 0
  },
  "half a year, no mileage, fast chargers only": { km: 0, years: 0.5, homeShare: 0, kasko: 1 }
};

export const FIELDS = [
  "total",
  "energy",
  "upkeep",
  "fees",
  "depreciation",
  "lostIncome",
  "oneOff",
  "endValue",
  "pensionLevy",
  "luxuryTax",
  "insurance",
  "servicing",
  "tyres",
  "repairs"
] as const satisfies (keyof Cost)[];

type Counted = Record<(typeof FIELDS)[number], number>;
/** By car, then by driver. */
type Reference = Record<string, { name: string } & Record<string, Counted>>;

const CENT = 0.01;
const toCents = (sum: number) => Number(roundTo(sum, CENT).toFixed(2));

export function countReference(): Reference {
  openFrozenCatalog();
  const countFor = (car: Car, habits: Partial<Settings>) => {
    const cost = ownershipCost(car, costTerms({ ...state.settings, ...habits }, defaults.tariffs));
    return Object.fromEntries(FIELDS.map((field) => [field, toCents(cost[field])]));
  };
  const countCar = (car: Car) => {
    const byDriver = Object.entries(DRIVERS).map(([driver, habits]) => [driver, countFor(car, habits)]);
    return { name: fullName(car), ...Object.fromEntries(byDriver) };
  };
  return Object.fromEntries(state.cars.map((car) => [car.id, countCar(car)]));
}
