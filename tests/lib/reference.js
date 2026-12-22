// The reference cars counted for a few drivers: shared by tests/reference.test.js and tests/update-reference.js.
import { costTerms, ownershipCost } from "../../site/js/logic/cost.js";
import { roundTo } from "../../site/js/ui/text.js";
import { defaults, state } from "../../site/js/store.js";
import { fullName } from "../../site/js/ui/names.js";
import { openFrozenCatalog } from "./frozen.js";

export const REFERENCE = "tests/fixtures/reference-expected.json";

/** Drivers with different habits: what each changes in the usual settings. */
export const DRIVERS = {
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
];

const CENT = 0.01;
const toCents = (sum) => Number(roundTo(sum, CENT).toFixed(2));

export function countReference() {
  openFrozenCatalog();
  const countFor = (car, habits) => {
    const cost = ownershipCost(car, costTerms({ ...state.settings, ...habits }, defaults.tariffs));
    return Object.fromEntries(FIELDS.map((field) => [field, toCents(cost[field])]));
  };
  const countCar = (car) => {
    const byDriver = Object.entries(DRIVERS).map(([driver, habits]) => [driver, countFor(car, habits)]);
    return { name: fullName(car), ...Object.fromEntries(byDriver) };
  };
  return Object.fromEntries(state.cars.map((car) => [car.id, countCar(car)]));
}
