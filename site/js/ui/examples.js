// The numbers in the explanations («Як ми рахуємо», the «?» notes) follow the visitor's own settings, currency and period.
// In index.html they stand as <span data-dv="name">, in help-texts.js as {name}.
import {
  BIGGER_WHEELS_FROM,
  exampleCosts,
  MONTHS_IN_YEAR,
  repairsByMileage,
  servicingByMileage,
  TYRE_LIFE_KM,
  TYRES
} from "../logic/cost.js";
import { defaults, terms } from "../store.js";
import { money } from "./money.js";
import { dayText, formatNumber, monthText, plainNumber, yearsText } from "./text.js";

const EXAMPLE_YEAR_COST = 4000; // «$4 000 на рік ≈ $333 на місяць»
const EXAMPLE_ELECTRIC_SHARE = 60; // percent, as a maker of a plug-in hybrid promises
const PARKED = { mileage: 0 };

const percent = (share) => String(Math.round(share * 100));

function mileageTexts({ km, refKm, mileage, mileSens }) {
  return {
    km: formatNumber(km),
    ref: formatNumber(refKm),
    maintX: plainNumber(servicingByMileage({ mileage })),
    repX: plainNumber(repairsByMileage({ mileage })),
    repTime: percent(repairsByMileage(PARKED)),
    repDist: percent(1 - repairsByMileage(PARKED)),
    mileSens: plainNumber(mileSens),
    mileHalf: plainNumber(mileSens / 2)
  };
}

function fuelTexts(current, example) {
  return {
    fuelL: money(current.fuelPrice, 2),
    fuelEx: money(example.fuel),
    evAdd: plainNumber(current.evExtra),
    dieselAdd: plainNumber(current.dieselReal),
    home: String(Math.round(current.homeShare)),
    phevPct: percent(current.phevReal),
    phevEx: String(Math.round(EXAMPLE_ELECTRIC_SHARE * current.phevReal)),
    gboSave: percent(example.lpgSaving),
    gboService: money(current.gboService),
    gboCost: money(current.gboCost),
    gboCostDI: money(current.gboCostDI)
  };
}

function upkeepTexts(current, example) {
  return {
    maintEx: money(example.servicing),
    maintExP: money(example.servicingPremium),
    repPct: percent(current.repMult),
    repGrow: money(current.repGrow),
    repGrowEv: money(current.repGrowEv),
    repGrowPrem: money(current.repGrow * current.repPremium),
    tyreMin: money(TYRES.small.set),
    tyreMax: money(TYRES.big.set),
    tyreUp: money(BIGGER_WHEELS_FROM),
    tyreLife: formatNumber(TYRE_LIFE_KM.usual),
    tyreLifeEv: formatNumber(TYRE_LIFE_KM.ev),
    tyreSet: money(example.tyreSet),
    tyreWear: money(example.tyreWear),
    tyreSwap: money(example.tyreChanges),
    tyreYr: money(example.tyreWear + example.tyreChanges)
  };
}

function feesTexts({ osagoUah, kaskoMini, kaskoPct, parkMonth, luxTax }, example) {
  return {
    os1: formatNumber(osagoUah.uptoCc1600),
    os2: formatNumber(osagoUah.uptoCc2000),
    os3: formatNumber(osagoUah.uptoCc3000),
    os4: formatNumber(osagoUah.overCc3000),
    osEv: formatNumber(osagoUah.ev),
    kaskoMini: money(kaskoMini),
    kaskoPct: plainNumber(kaskoPct),
    kaskoEx: money(example.casco),
    park: money(parkMonth * MONTHS_IN_YEAR),
    lux: money(luxTax),
    luxUah: formatNumber(defaults.luxuryTax.uah),
    luxYear: String(defaults.luxuryTax.listYear)
  };
}

function valueTexts(current, example) {
  return {
    years: yearsText(current.years),
    newFirst: plainNumber(current.newFirst),
    minValue: money(current.minValue),
    depBuy: money(example.price),
    depSell: money(example.endValue),
    depLoss: money(example.lost),
    depYr: money(example.lostPerYear),
    rate: plainNumber(current.rate),
    oppEx: money(example.lostIncome),
    oppFull: money(example.fullLostIncome),
    swapIce: money(current.swapIce),
    swapEv: money(current.swapEv),
    sellPct: plainNumber(current.sellPct)
  };
}

export function exampleTexts() {
  const current = terms();
  const example = exampleCosts(current);
  return {
    total4: money(EXAMPLE_YEAR_COST),
    month4: money(EXAMPLE_YEAR_COST / MONTHS_IN_YEAR),
    ...mileageTexts(current),
    ...fuelTexts(current, example),
    ...upkeepTexts(current, example),
    ...feesTexts(current, example),
    ...valueTexts(current, example),
    asOfMonth: monthText(defaults.pricesDate),
    asOfDay: dayText(defaults.pricesDate)
  };
}
