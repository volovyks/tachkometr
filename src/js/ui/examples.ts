// The numbers in the explanations («Як ми рахуємо», the «?» notes) come from the calculation itself and follow the visitor's
// settings, currency and period. In index.html they stand as <span data-number="name">, in help-texts.ts as {name}.
import {
  exampleCosts,
  MILEAGE_STEP,
  MONTHS_IN_YEAR,
  repairsByMileage,
  repairsGrowth,
  ROAD_USE,
  SERVICE,
  SERVICE_PRICE,
  servicingByMileage,
  type Terms,
  TYRE_LIFE_KM,
  TYRE_LIFE_YEARS,
  TYRES,
  UNDER_USUAL_KM
} from "../logic/cost.ts";
import { defaults, terms } from "../store.ts";
import { money } from "./money.ts";
import { WINTER_LOSS_PCT } from "./range.ts";
import { dayText, formatNumber, monthText, plainNumber, yearsText } from "./text.ts";

const EXAMPLE_YEAR_COST = 4000; // «$4 000 на рік ≈ $333 на місяць»
const PARKED = { mileage: 0 };

type Example = ReturnType<typeof exampleCosts>;

const percent = (share: number) => String(Math.round(share * 100));

function drivingTexts({ km, usualKm, years, mileage, mileageLossPct }: Terms) {
  return {
    km: formatNumber(km),
    usualKm: formatNumber(usualKm),
    years: yearsText(years),
    servicingFactor: plainNumber(servicingByMileage({ mileage })),
    repairsFactor: plainNumber(repairsByMileage({ mileage })),
    servicingByTimePct: percent(servicingByMileage(PARKED)),
    repairsByTimePct: percent(repairsByMileage(PARKED)),
    kmStep: formatNumber(MILEAGE_STEP),
    moreKmLossPct: plainNumber(mileageLossPct),
    lessKmGainPct: plainNumber(mileageLossPct * UNDER_USUAL_KM)
  };
}

function energyTexts(current: Terms, example: Example) {
  return {
    fuelPrice: money(current.fuelPrice, 2),
    fuelUse: plainNumber(example.fuelUse),
    fuelCost: money(example.fuel),
    cityPct: percent(ROAD_USE.combustion.city),
    highwayPct: percent(-ROAD_USE.combustion.highway),
    evHighwayPct: percent(ROAD_USE.electric.highway),
    dieselExtraPct: plainNumber(current.dieselExtraUsePct),
    evExtraPct: plainNumber(current.evExtraUsePct),
    homePct: String(Math.round(current.homeShare)),
    phevRealPct: percent(current.phevRealFactor),
    winterLossPct: String(WINTER_LOSS_PCT),
    lpgExtraPct: plainNumber(current.lpgExtraUsePct),
    lpgSavingPct: percent(example.lpgSaving),
    lpgService: money(current.lpgKitService),
    lpgKit: money(current.lpgKitCost),
    lpgKitDI: money(current.lpgKitCostDI)
  };
}

function upkeepTexts(current: Terms, example: Example) {
  const dealer = SERVICE_PRICE[SERVICE.dealer];
  const self = SERVICE_PRICE[SERVICE.self];
  return {
    servicing: money(example.servicing),
    servicingPremium: money(example.servicingPremium),
    premiumFactor: plainNumber(current.servicing.premium),
    dealerServicing: plainNumber(dealer.servicing),
    dealerRepairs: plainNumber(dealer.repairs),
    selfServicing: plainNumber(self.servicing),
    selfRepairs: plainNumber(self.repairs),
    repairsGrowth: money(repairsGrowth({}, current)),
    repairsGrowthPremium: money(repairsGrowth({ isPremium: true }, current)),
    repairsGrowthEv: money(repairsGrowth({ isElectric: true }, current)),
    tyresFrom: money(TYRES.small.set),
    tyresTo: money(TYRES.big.set),
    tyreKm: formatNumber(TYRE_LIFE_KM.usual),
    tyreKmEv: formatNumber(TYRE_LIFE_KM.ev),
    tyreYears: yearsText(TYRE_LIFE_YEARS),
    tyres: money(example.tyres)
  };
}

function feesTexts({ osagoUah, cascoMini, cascoFullPct, parkMonth }: Terms) {
  return {
    insurance1600: formatNumber(osagoUah.uptoCc1600),
    insurance2000: formatNumber(osagoUah.uptoCc2000),
    insurance3000: formatNumber(osagoUah.uptoCc3000),
    insuranceBig: formatNumber(osagoUah.overCc3000),
    insuranceEv: formatNumber(osagoUah.ev),
    cascoMini: money(cascoMini),
    cascoFullPct: plainNumber(cascoFullPct),
    parking: money(parkMonth * MONTHS_IN_YEAR),
    luxuryTaxUah: formatNumber(defaults.luxuryTax.uah),
    luxuryListYear: String(defaults.luxuryTax.listYear)
  };
}

function valueTexts(current: Terms, example: Example) {
  const levy = current.pensionLevyPct;
  return {
    price: money(example.price),
    lossPct: plainNumber(example.lossPct),
    soldFor: money(example.endValue),
    lost: money(example.lost),
    lostPerYear: money(example.lostPerYear),
    newCarLossPct: plainNumber(current.newCarLossPct),
    scrapValue: money(current.scrapValue),
    depositPct: plainNumber(current.depositPct),
    lostIncome: money(example.lostIncome),
    lostIncomeInAll: money(example.lostIncomeInAll),
    buying: money(current.buyingCost),
    buyingEv: money(current.buyingCostEv),
    pensionLevyPct: `${levy.at(0)}–${levy.at(-1)}`,
    sellingPct: plainNumber(current.sellingPct)
  };
}

export function exampleTexts(): Record<string, string> {
  const current = terms();
  const example = exampleCosts(current);
  return {
    yearCost: money(EXAMPLE_YEAR_COST),
    monthCost: money(EXAMPLE_YEAR_COST / MONTHS_IN_YEAR),
    ...drivingTexts(current),
    ...energyTexts(current, example),
    ...upkeepTexts(current, example),
    ...feesTexts(current),
    ...valueTexts(current, example),
    pricesMonth: monthText(defaults.pricesDate),
    pricesDay: dayText(defaults.pricesDate),
    ratingYear: String(defaults.ratingYear)
  };
}
