// What owning a car costs per year. All price arithmetic of the site is in this file: pure functions, no page and no data loading.
//
//   car    a car from data/cars.ts: price, year, fuel, use …; sums in dollars
//   terms  everything else the sum depends on: the visitor's settings and the tariffs from defaults.json, see costTerms()
//
// ownershipCost() puts the parts together. The «Як ми рахуємо» section in index.html explains the same rules to visitors:
// when a rule changes here, change it there too.

import type { Car, Fuel, Settings, Size, Tariffs } from "../types.ts";
import { average, sum } from "./numbers.ts";

/** Paid from the pocket during the year. */
export const POCKET_PARTS = ["energy", "upkeep", "fees"] as const;
/** Not seen: the car gets cheaper, the money paid for it earns nothing, buying and selling cost once. */
export const HIDDEN_PARTS = ["depreciation", "lostIncome", "oneOff"] as const;
export const COST_PARTS = [...POCKET_PARTS, ...HIDDEN_PARTS] as const;
export type CostPart = (typeof COST_PARTS)[number];

// what the choices in the settings are saved as
export const LPG = { none: 0, installed: 1, toInstall: 2 };
export const CASCO = { none: 0, mini: 1, full: 2 };
export const SERVICE = { garage: 0, dealer: 1, self: 2 };
export const NIGHT_TARIFF = 1;

export const MONTHS_IN_YEAR = 12;
const DAYS_IN_YEAR = 365;
const RATED_KM = 100; // fuel use is per 100 km
const SHORTEST_OWNERSHIP = 1; // years, when the settings have none

/** What the car's value and repairs depend on. */
type ValuedCar = Pick<
  Car,
  "price" | "newPrice" | "year" | "depreciation" | "repairs" | "fuel" | "brand" | "luxTaxMaxAge"
>;

const limit = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
const fraction = (percent: number) => percent / 100;
const percentOf = (percent: number, amount: number) => fraction(percent) * amount;
const asPercent = (value: number) => limit(value, 0, 100);

export interface Terms extends Settings, Tariffs {
  /** 1 at the usual mileage */
  mileage: number;
}

/** Settings and tariffs as one object, with impossible values brought into range once, so that no formula has to check them. */
export function costTerms(settings: Settings, tariffs: Tariffs): Terms {
  const km = Math.max(settings.km, 0);
  return {
    ...tariffs,
    ...settings,
    km,
    mileage: km / tariffs.usualKm, // 1 at the usual mileage
    years: settings.years > 0 ? settings.years : SHORTEST_OWNERSHIP,
    cityShare: asPercent(settings.cityShare),
    homeShare: asPercent(settings.homeShare)
  };
}

// ---- fuel and charging ----

// how much more (or less) a car uses in the city and on the highway than in the half-and-half cycle of the catalog
export const ROAD_USE = {
  combustion: { city: 0.2, highway: -0.15 },
  hybrid: { city: -0.05, highway: 0.1 },
  electric: { city: -0.1, highway: 0.2 }
};
const EVEN_CITY_SHARE = 50; // the cycle is half city, half highway
const REAL_RANGE = 0.85; // of the rated one

function roadFactor(engine: keyof typeof ROAD_USE, { cityShare }: Terms) {
  const { city, highway } = ROAD_USE[engine];
  const offBalance = (cityShare - EVEN_CITY_SHARE) / EVEN_CITY_SHARE; // -1 only highway, 1 only city
  return 1 + (offBalance >= 0 ? city * offBalance : highway * -offBalance);
}

export function homeElectricityPrice({ elecPrice, night, nightPriceFactor }: Terms) {
  return night === NIGHT_TARIFF ? elecPrice * nightPriceFactor : elecPrice;
}

/** Average price of a kWh. homeLimit: the largest share the car can take at home. */
export function electricityPrice(terms: Terms, homeLimit = 1) {
  const home = Math.min(fraction(terms.homeShare), homeLimit);
  return home * homeElectricityPrice(terms) + (1 - home) * terms.pubPrice;
}

/** The share of the yearly distance that one full charge a night gives (above 1: more than enough). */
function nightChargeShare({ range }: Pick<Car, "range">, { km }: Terms) {
  return range > 0 && km > 0 ? (range * REAL_RANGE * DAYS_IN_YEAR) / km : Infinity;
}

/** The share of a plug-in hybrid's distance driven on electricity: set by the visitor, or what owners really get. */
export function electricShare(car: Pick<Car, "electricShare" | "range">, terms: Terms) {
  if (terms.phevEl >= 0) return fraction(asPercent(terms.phevEl));
  const real = fraction(asPercent(car.electricShare)) * terms.phevRealFactor;
  return Math.min(real, nightChargeShare(car, terms));
}

/** Litres per 100 km. Rated diesel figures are optimistic; estimated ones are already near what owners report. */
export function realFuelUse(car: Car, { dieselExtraUsePct }: Terms) {
  return car.fuel === "diesel" && !car.estimated ? car.use * (1 + fraction(dieselExtraUsePct)) : car.use;
}

export function lpgUse(car: Car, { lpgExtraUsePct }: Terms) {
  return car.use * (1 + fraction(lpgExtraUsePct));
}

function electricCostPerKm(kwhPer100: number, price: number, terms: Terms) {
  return (kwhPer100 * roadFactor("electric", terms) * (1 + fraction(terms.evExtraUsePct)) * price) / RATED_KM;
}

function fuelCostPerKm(car: Car, terms: Terms) {
  if (hasLpgKit(car, terms)) return (lpgUse(car, terms) * roadFactor("combustion", terms) * terms.lpgPrice) / RATED_KM;
  const prices: Partial<Record<Fuel, number>> = { diesel: terms.dieselPrice, lpg: terms.lpgPrice };
  const price = prices[car.fuel] ?? terms.fuelPrice;
  const engine = car.fuel === "hybrid" || car.fuel === "phev" ? "hybrid" : "combustion";
  return (realFuelUse(car, terms) * roadFactor(engine, terms) * price) / RATED_KM;
}

export function energyCostPerKm(car: Car, terms: Terms) {
  // beyond one charge a night an electric car is charged at fast stations
  if (car.fuel === "ev")
    return electricCostPerKm(car.use, electricityPrice(terms, nightChargeShare(car, terms)), terms);
  if (car.fuel !== "phev") return fuelCostPerKm(car, terms);
  const share = electricShare(car, terms);
  return (
    share * electricCostPerKm(car.electricUse, electricityPrice(terms), terms) + (1 - share) * fuelCostPerKm(car, terms)
  );
}

// ---- LPG kit ----

const DIRECT_INJECTION = /TSI|TFSI|FSI|GDI|T-GDI|EcoBoost|DIG-T|THP|PureTech|SkyActiv-G|безпосередн/i;

export function hasLpgKit(car: Car, { gbo }: Terms) {
  return car.fuel === "petrol" && (gbo === LPG.installed || gbo === LPG.toInstall);
}

function lpgServiceCost(car: Car, terms: Terms) {
  return hasLpgKit(car, terms) ? terms.lpgKitService * terms.mileage : 0;
}

function lpgInstallCost(car: Car, terms: Terms) {
  if (terms.gbo !== LPG.toInstall || !hasLpgKit(car, terms)) return 0;
  return DIRECT_INJECTION.test(`${car.engine} ${car.name}`) ? terms.lpgKitCostDI : terms.lpgKitCost;
}

/** What the kit gives a petrol car: per year, and over the whole ownership when it is still to be installed. */
export function lpgSaving(car: Car, terms: Terms) {
  const fuel = terms.km * (energyCostPerKm(car, { ...terms, gbo: LPG.none }) - energyCostPerKm(car, terms));
  const service = lpgServiceCost(car, terms);
  const install = lpgInstallCost(car, terms);
  const perYear = fuel - service;
  return { fuel, service, install, perYear, total: perYear * terms.years - install, paybackYears: install / perYear };
}

// ---- insurance, tax, parking ----

const INSURANCE_BY_ENGINE: { toCc: number; tariff: keyof Tariffs["osagoUah"] }[] = [
  { toCc: 1600, tariff: "uptoCc1600" },
  { toCc: 2000, tariff: "uptoCc2000" },
  { toCc: 3000, tariff: "uptoCc3000" },
  { toCc: Infinity, tariff: "overCc3000" }
];

/** Compulsory insurance (ОСЦПВ): the average price in Ukraine by engine size. */
export function insuranceCost({ fuel, engineCc }: Car, { osagoUah, uahRate }: Terms) {
  const tariff = fuel === "ev" ? "ev" : INSURANCE_BY_ENGINE.find(({ toCc }) => engineCc <= toCc)!.tariff;
  return Math.round(osagoUah[tariff] / uahRate);
}

/** Voluntary insurance (КАСКО): mini is a flat sum, full is a share of the car's value. */
export function cascoCost(value: number, { kasko, cascoMini, cascoFullPct }: Terms) {
  if (kasko === CASCO.mini) return cascoMini;
  return kasko === CASCO.full ? percentOf(cascoFullPct, value) : 0;
}

/** Only models on the ministry's list pay, while they are no older than the list says. */
export function luxuryTax(car: ValuedCar, age: number, { luxTax }: Terms) {
  return car.luxTaxMaxAge > 0 && age <= car.luxTaxMaxAge ? luxTax : 0;
}

// ---- servicing, tyres, repairs ----

/** How prices differ from an independent garage. Repairs move less, since parts dominate their price. */
export const SERVICE_PRICE: Record<number, { servicing: number; repairs: number }> = {
  [SERVICE.garage]: { servicing: 1, repairs: 1 },
  [SERVICE.dealer]: { servicing: 1.6, repairs: 1.3 },
  [SERVICE.self]: { servicing: 0.6, repairs: 0.8 }
};
const REPAIRS_BY_TIME = 0.2; // the share of repairs that comes with time, whatever the mileage
const SERVICING_BY_TIME = 0.5; // oil and fluids are changed at least once a year
const NEXT_CLASS: Record<Size, Size> = {
  small: "compact",
  compact: "mid",
  mid: "large",
  large: "large",
  offroad: "offroad"
};
const EV_SERVICING: Record<Size, keyof Tariffs["servicing"] & `ev${string}`> = {
  small: "evSmall",
  compact: "evCompact",
  mid: "evMid",
  large: "evLarge",
  offroad: "evLarge"
};

export const servicingByMileage = ({ mileage }: Pick<Terms, "mileage">) =>
  SERVICING_BY_TIME + (1 - SERVICING_BY_TIME) * mileage;
export const repairsByMileage = ({ mileage }: Pick<Terms, "mileage">) =>
  REPAIRS_BY_TIME + (1 - REPAIRS_BY_TIME) * mileage;

const isPremium = (car: ValuedCar, { servicing }: Terms) => servicing.premiumBrands.includes(car.brand);

function serviceClass({ body, size }: Car) {
  if (body === "pickup") return "offroad";
  return body === "suv" ? NEXT_CLASS[size] : size;
}

/** Planned servicing at the usual mileage in an independent garage: by class and brand, not by the car's price. */
export function usualServicing(car: Car, terms: Terms) {
  const rules = terms.servicing;
  const electric = car.fuel === "ev";
  const carClass = serviceClass(car);
  let price = rules[electric ? EV_SERVICING[carClass] : carClass];
  if (isPremium(car, terms)) price *= electric ? rules.premiumEv : rules.premium;
  if (car.fuel === "diesel") price *= rules.diesel;
  if (car.fuel === "hybrid" || car.fuel === "phev") price *= rules.hybrid;
  if (!electric && car.engineCc > rules.bigEngineCc) price *= rules.bigEngine;
  return Math.round(price);
}

export function servicingCost(car: Car, terms: Terms) {
  return usualServicing(car, terms) * servicingByMileage(terms) * SERVICE_PRICE[terms.svcMode].servicing;
}

/** How much dearer repairs get with every year of age, at the usual mileage in an independent garage. */
export function repairsGrowth(
  { isElectric, isPremium: premium }: { isElectric?: boolean; isPremium?: boolean },
  terms: Terms
) {
  const growth = isElectric ? terms.repairsGrowthEv : terms.repairsGrowth;
  return growth * (premium ? terms.repairsPremiumFactor : 1) * terms.repairsFactor;
}

/** Unplanned repairs in the given year of ownership: they grow with age, and distance adds to the wear. */
export function repairsCost(car: ValuedCar, year: number, terms: Terms) {
  const growth = repairsGrowth({ isElectric: car.fuel === "ev", isPremium: isPremium(car, terms) }, terms);
  const wear = repairsByMileage(terms);
  return (car.repairs * terms.repairsFactor + growth * year * wear) * SERVICE_PRICE[terms.svcMode].repairs * wear;
}

type TyreSize = "small" | "compact" | "mid" | "suvSmall" | "suvCompact" | "large" | "big";
// a set of four of a mid-range brand and one seasonal change, by wheel size, Ukraine late 2026
export const TYRES: Record<TyreSize, { set: number; change: number; bigger: TyreSize }> = {
  small: { set: 205, change: 22, bigger: "compact" },
  compact: { set: 265, change: 22, bigger: "mid" },
  mid: { set: 355, change: 25, bigger: "large" },
  suvSmall: { set: 300, change: 25, bigger: "suvCompact" },
  suvCompact: { set: 380, change: 30, bigger: "large" },
  large: { set: 470, change: 30, bigger: "big" },
  big: { set: 665, change: 40, bigger: "big" }
};
export const TYRE_LIFE_KM = { usual: 45000, ev: 35000 };
export const TYRE_LIFE_YEARS = 7; // even without a kilometre
const TYRE_SETS = 2; // summer and winter
const TYRE_CHANGES = 2; // spring and autumn
const TYRE_EV_PRICE = 1.15;
const BIGGER_WHEELS_FROM = 60000; // showroom price
const SUV_TYRES: Record<Size, TyreSize> = {
  small: "suvSmall",
  compact: "suvCompact",
  mid: "large",
  large: "big",
  offroad: "big"
};

function tyreSize({ body, size, newPrice }: Car) {
  let tyres: TyreSize = size === "offroad" ? "large" : size;
  if (body === "suv") tyres = SUV_TYRES[size];
  if (body === "pickup") tyres = size === "compact" ? "large" : "big";
  return newPrice >= BIGGER_WHEELS_FROM ? TYRES[tyres].bigger : tyres;
}

/** A summer and a winter set wear out in turn; even unused tyres are replaced in time. */
export function tyreWearCost(setPrice: number, lifeKm: number, km: number) {
  return setPrice * Math.max(km / lifeKm, TYRE_SETS / TYRE_LIFE_YEARS);
}

export function tyresCost(car: Car, { km }: Terms) {
  const { set, change } = TYRES[tyreSize(car)];
  const wear =
    car.fuel === "ev"
      ? tyreWearCost(set * TYRE_EV_PRICE, TYRE_LIFE_KM.ev, km)
      : tyreWearCost(set, TYRE_LIFE_KM.usual, km);
  return wear + TYRE_CHANGES * change;
}

// ---- the car's value ----

const MAX_DEPRECIATION = 0.6;
const VAT = 1.2;
export const MILEAGE_STEP = 10000; // km; mileageLossPct percent is added per step over the usual mileage
const UNDER_USUAL_KM = 0.5; // a smaller mileage saves half of what the same extra mileage takes

const ageOf = (car: ValuedCar, { year }: Terms) => Math.max(year - car.year, 0);

/** New from the showroom: the catalog has a showroom price. A listing of the current year is a used car. */
const isNew = (car: ValuedCar, terms: Terms) => ageOf(car, terms) === 0 && car.newPrice > 0;

/** The share of its value the car loses per year at the visitor's mileage. */
export function depreciationRate(car: ValuedCar, { km, usualKm, mileageLossPct }: Terms) {
  const extraSteps = (km - usualKm) / MILEAGE_STEP;
  const byMileage = fraction(mileageLossPct) * extraSteps * (extraSteps < 0 ? UNDER_USUAL_KM : 1);
  return limit(fraction(car.depreciation) + byMileage, 0, MAX_DEPRECIATION);
}

/** The value after a year or a part of it, never below the price for scrap (or the car's own price, when it is lower). */
function valueAfter(value: number, rate: number, length: number, scrap: number) {
  return Math.max(value * (1 - rate) ** length, scrap);
}

/**
 * What the price of the car would have earned on a deposit in a part of the ownership, as a yearly sum. Without the car the
 * whole price stays on the deposit and the interest is added to it, so every year earns more than the one before.
 */
function depositIncome(price: number, start: number, length: number, { depositPct }: Terms) {
  const growth = 1 + fraction(depositPct);
  return (price * (growth ** (start + length) - growth ** start)) / length;
}

/** Pension levy on the first registration of a new car: a share of the price without VAT, by price bands in hryvnias. */
export function pensionLevy(car: Car, terms: Terms) {
  if (car.fuel === "ev" || !isNew(car, terms)) return 0;
  const price = car.price / VAT;
  const band = terms.pensionUah.filter((threshold) => price * terms.uahRate > threshold).length;
  return percentOf(terms.pensionLevyPct[band], price);
}

function buyingCost(car: Car, terms: Terms) {
  const chargesAtHome = car.fuel === "ev" || car.fuel === "phev"; // needs a home charger
  return (chargesAtHome ? terms.buyingCostEv : terms.buyingCost) + pensionLevy(car, terms) + lpgInstallCost(car, terms);
}

// ---- the whole sum ----

interface Period {
  length: number;
  end: number;
  repairs: number;
  casco: number;
  luxuryTax: number;
  lostIncome: number;
}

/** What differs from year to year, as yearly sums. The last period may be a part of a year (length below 1). */
function ownershipPeriods(car: ValuedCar, terms: Terms) {
  const usualRate = depreciationRate(car, terms);
  const firstRate = isNew(car, terms) ? Math.max(usualRate, fraction(terms.newCarLossPct)) : usualRate;
  const scrap = Math.min(car.price, terms.scrapValue);
  const age = ageOf(car, terms);
  const periods: Period[] = [];
  let start = car.price;
  for (let year = 0; year < terms.years; year++) {
    const length = Math.min(1, terms.years - year);
    const end = valueAfter(start, year ? usualRate : firstRate, length, scrap);
    const value = average(start, end);
    periods.push({
      length,
      end,
      repairs: repairsCost(car, year, terms),
      casco: cascoCost(value, terms),
      luxuryTax: luxuryTax(car, age + year, terms),
      lostIncome: depositIncome(car.price, year, length, terms)
    });
    start = end;
  }
  return periods;
}

const averageOf = (periods: Period[], key: keyof Period, years: number) =>
  sum(periods.map((period) => period[key] * period.length)) / years;

/** What stays the same every year. */
function steadyCosts(car: Car, terms: Terms) {
  const energyPerKm = energyCostPerKm(car, terms);
  return {
    energyPerKm,
    energy: terms.km * energyPerKm,
    servicing: servicingCost(car, terms),
    tyres: tyresCost(car, terms),
    lpgService: lpgServiceCost(car, terms),
    insurance: insuranceCost(car, terms),
    parking: terms.parkMonth * MONTHS_IN_YEAR
  };
}

/** The yearly cost of owning the car: the total, its six parts (COST_PARTS) and what they are made of. */
export function ownershipCost(car: Car, terms: Terms) {
  const { years, km } = terms;
  const periods = ownershipPeriods(car, terms);
  const perYear = (key: keyof Period) => averageOf(periods, key, years);

  const steady = steadyCosts(car, terms);
  const repairs = perYear("repairs");
  const casco = perYear("casco");
  const tax = perYear("luxuryTax");
  const endValue = periods.at(-1)!.end;
  const buying = buyingCost(car, terms);
  const selling = percentOf(terms.sellingPct, endValue); // haggling or a dealer's margin

  const parts: Record<CostPart, number> = {
    energy: steady.energy,
    upkeep: steady.servicing + steady.tyres + steady.lpgService + repairs,
    fees: steady.insurance + steady.parking + casco + tax,
    depreciation: (car.price - endValue) / years,
    lostIncome: perYear("lostIncome"),
    oneOff: (buying + selling) / years
  };
  const total = sum(COST_PARTS.map((part) => parts[part]));

  return {
    ...steady,
    ...parts,
    total,
    perKm: km > 0 ? total / km : null,
    repairs,
    casco,
    luxuryTax: tax,
    buying,
    pensionLevy: pensionLevy(car, terms),
    selling,
    endValue,
    depreciationRate: depreciationRate(car, terms)
  };
}

export type Cost = ReturnType<typeof ownershipCost>;

/**
 * Money spent by the end of each year of ownership, starting with the purchase, and what the sale gives back.
 * The last sum less the money back equals the yearly total times the years.
 */
export function cashFlow(car: Car, terms: Terms) {
  const { buying, selling, endValue } = ownershipCost(car, terms);
  const { energy, servicing, tyres, lpgService, insurance, parking } = steadyCosts(car, terms);
  const steady = energy + servicing + tyres + lpgService + insurance + parking;
  const years = [0];
  const spent = [car.price + buying];
  for (const { length, repairs, casco, luxuryTax: tax, lostIncome } of ownershipPeriods(car, terms)) {
    years.push(years.at(-1)! + length);
    spent.push(spent.at(-1)! + (steady + repairs + casco + tax + lostIncome) * length);
  }
  const back = endValue - selling;
  return { years, spent, back, net: spent.at(-1)! - back };
}

/** An ordinary car for the examples in the texts: a compact one of a mass brand. */
const EXAMPLE_CAR = {
  price: 10000,
  depreciation: 8,
  use: 7,
  size: "compact",
  year: 0,
  newPrice: 0,
  repairs: 0,
  fuel: "petrol",
  brand: "",
  luxTaxMaxAge: 0
} as const;

/** The numbers in the «Як ми рахуємо» examples. */
export function exampleCosts(terms: Terms) {
  const { km, years, servicing, fuelPrice, lpgPrice } = terms;
  const { price, depreciation, use, size } = EXAMPLE_CAR;
  const periods = ownershipPeriods(EXAMPLE_CAR, { ...terms, km: terms.usualKm });
  const endValue = periods.at(-1)!.end;
  const servicingPrice = servicing[size] * servicingByMileage(terms);
  const { set, change } = TYRES[size];
  return {
    price,
    lossPct: depreciation,
    fuelUse: use,
    endValue,
    lost: price - endValue,
    lostPerYear: (price - endValue) / years,
    lostIncome: averageOf(periods, "lostIncome", years),
    lostIncomeInAll: averageOf(periods, "lostIncome", years) * years,
    fuel: ((km * use) / RATED_KM) * fuelPrice,
    servicing: servicingPrice,
    servicingPremium: servicingPrice * servicing.premium,
    tyres: tyreWearCost(set, TYRE_LIFE_KM.usual, km) + TYRE_CHANGES * change,
    lpgSaving: 1 - ((1 + fraction(terms.lpgExtraUsePct)) * lpgPrice) / fuelPrice
  };
}
