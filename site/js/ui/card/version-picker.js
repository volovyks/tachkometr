// The version picker of the card: generation, then modification, then year (see logic/versions.js).
import { FUELS } from "../../data/labels.js";
import { average, groupBy, minBy } from "../../logic/numbers.js";
import { modelKey, pickVersion, VERSION_STEPS, versionsForStep } from "../../logic/versions.js";
import { carById, catalogFilter, costOf, state, versionsOf } from "../../store.js";
import { chevron } from "../dom.js";
import {
  isMonthly,
  money,
  perPeriod,
  perPeriodText,
  periodMoney,
  thousands,
  thousandsUnit,
  toCurrency
} from "../money.js";
import { modelName, modificationText } from "../names.js";
import { counted, currencySign, escapeHtml, formatNumber, range, yearSpan } from "../text.js";

const STEP_NAMES = { generation: "Покоління", modification: "Модифікація", year: "Рік" };
const LONG_LIST = 8; // more modifications get fuel headings, more years are written as «’17»
const FUEL_ORDER = ["petrol", "lpg", "diesel", "hybrid", "phev", "ev"];

/** «Показати ще …» was pressed for this model: the versions that the filters hide are shown too. */
let unfilteredModel = null;

const isUnfiltered = (car) => unfilteredModel === modelKey(car);

function offeredVersions(car) {
  const versions = versionsOf(car);
  if (isUnfiltered(car)) return versions;
  const fits = catalogFilter();
  return versions.filter((other) => other === car || fits(other));
}

const cheapestToOwn = (cars) => minBy(cars, (car) => costOf(car).total);
const oldest = (cars) => minBy(cars, ({ year }) => year);

// ---- order and names of the choices; a choice is { value, cars } ----

const yearsMiddle = (cars) => {
  const years = cars.map(({ year }) => year);
  return average(Math.min(...years), Math.max(...years));
};

const ORDER = {
  // by the middle of the years, so that «I 2004–2010» comes before «II 2004–2013»
  generation: (versions) => {
    const middles = new Map(
      [...groupBy(versions, ({ generation }) => generation)].map(([k, v]) => [k, yearsMiddle(v)])
    );
    return (a, b) => middles.get(a.value) - middles.get(b.value) || a.value.localeCompare(b.value);
  },
  modification: () => (a, b) => {
    const [first, second] = [oldest(a.cars), oldest(b.cars)];
    const fuels = FUEL_ORDER.indexOf(first.fuel) - FUEL_ORDER.indexOf(second.fuel);
    return fuels || first.hp - second.hp || a.value.localeCompare(b.value);
  },
  year: () => (a, b) => a.value - b.value
};

/** Versions without a generation next to generations with names. */
function namelessGeneration(cars, offered) {
  const named = offered.filter(({ generation }) => generation).map(({ year }) => year);
  const years = cars.map(({ year }) => year);
  if (named.length && Math.min(...years) > Math.max(...named)) return "Новіше";
  return named.length && Math.max(...years) < Math.min(...named) ? "Старіше" : "Інші";
}

// ---- HTML ----

function yearBars(choices, car) {
  const cars = choices.map((choice) => oldest(choice.cars));
  const cheapest = Math.min(...cars.map((version) => costOf(version).total));
  const highestPrice = Math.max(...cars.map(({ price }) => price));
  // a month in dollars or euros is written in full: in thousands every year would round to the same «0,2»
  const isInFull = isMonthly() && state.currency !== "UAH";
  const costUnit = isInFull ? currencySign(state.currency) : thousandsUnit();
  const bar = (version) => {
    const { year, price } = version;
    const { total } = costOf(version);
    const cost = isInFull ? formatNumber(toCurrency(perPeriod(total))) : thousands(perPeriod(total));
    const isCheapest = total === cheapest;
    const title = `${year}: ціна ${money(price)}, ${periodMoney(total)} ${perPeriodText()}`;
    return (
      `<button type="button" data-pick="year" data-v="${year}" aria-pressed="${year === car.year}" class="${isCheapest ? "low" : ""}" title="${title}">` +
      `<small>${thousands(price)}<span class="sr"> ${thousandsUnit()} покупка,</span></small>` +
      `<b class="bw"><i style="height:${((price / highestPrice) * 100).toFixed(0)}%"></i></b>` +
      `<span>${cars.length > LONG_LIST ? `’${String(year).slice(2)}` : year}</span>` +
      `<em>${cost}<span class="sr"> ${costUnit} ${perPeriodText()}${isCheapest ? ", найдешевший у володінні" : ""}</span></em></button>`
    );
  };
  return `<div class="ychart"><span class="lbl">Рік <small>ціна, ${thousandsUnit()}; <b class="lowk">зелений</b> — найдешевший у володінні</small></span><div class="ybars">${cars.map(bar).join("")}</div></div>`;
}

function choiceList(stepKey, choices, { car, offered, siblings }) {
  const isGeneration = stepKey === "generation";
  const { valueOf } = VERSION_STEPS.find(({ key }) => key === stepKey);
  const nameOf = ({ value, cars }) =>
    isGeneration ? value || namelessGeneration(cars, offered) : modificationText(oldest(cars), siblings);
  const generationYears = ({ value }) =>
    isGeneration ? `<small>${yearSpan(versionsOf(car).filter(({ generation }) => generation === value))}</small>` : "";

  const isCurrent = ({ value }) => value === valueOf(car);
  const current = choices.find(isCurrent);
  const fuelOf = ({ cars }) => oldest(cars).fuel;
  const hasFuelHeads = choices.length > LONG_LIST && new Set(choices.map(fuelOf)).size > 1;

  const button = (choice, i) => {
    const isFuelFirst = hasFuelHeads && (i === 0 || fuelOf(choices[i - 1]) !== fuelOf(choice));
    const head = isFuelFirst ? `<span class="vgrp">${FUELS[fuelOf(choice)]}</span>` : "";
    const lowest = money(costOf(cheapestToOwn(choice.cars)).total);
    return `${head}<button type="button" data-pick="${stepKey}" data-v="${escapeHtml(choice.value)}" aria-pressed="${isCurrent(choice)}" title="від ${lowest} на рік">${escapeHtml(nameOf(choice))}${generationYears(choice)}</button>`;
  };
  // each step is one line with the current choice; a press opens the full list
  return (
    `<details class="vsel"><summary><span class="vsl">${STEP_NAMES[stepKey]}</span>` +
    `<span class="vsv">${escapeHtml(nameOf(current))}${generationYears(current)}</span>` +
    `<span class="vsn">${choices.length}</span>${chevron()}</summary>` +
    `<div class="chips vpick${hasFuelHeads ? " vgrouped" : ""}"><span class="lbl">${STEP_NAMES[stepKey]}</span>${choices.map(button).join("")}</div></details>`
  );
}

function stepHtml({ key, valueOf }, stepIndex, car, offered) {
  const values = new Set(offered.map(valueOf));
  // a lone modification, or a lone generation without a name, has nothing to pick
  if (values.size === 1 && (key === "modification" || (key === "generation" && values.has("")))) return "";
  const siblings = versionsForStep(offered, car, stepIndex);
  const choices = [...groupBy(siblings, valueOf)].map(([value, cars]) => ({ value, cars }));
  choices.sort(ORDER[key](versionsOf(car)));
  if (key !== "year") return choiceList(key, choices, { car, offered, siblings });
  return choices.length > 1 ? yearBars(choices, car) : ""; // the only year is in the card's heading
}

function summaryHtml(car, offered) {
  const prices = offered.map(({ price }) => price);
  const [lowest, highest] = [Math.min(...prices), Math.max(...prices)];
  const cheapest = cheapestToOwn(offered);
  let verdict = "";
  if (cheapest !== car)
    verdict = ` <button type="button" class="linkb" data-pick-id="${escapeHtml(cheapest.id)}">Найдешевша у володінні: ${escapeHtml(cheapest.modification)} ${cheapest.year}</button>`;
  else if (offered.length > 1) verdict = ' <span class="okb">Ця версія найдешевша у володінні.</span>';
  return `<p class="vsum">${escapeHtml(modelName(car))}: ${counted(offered.length, ["версія", "версії", "версій"])}, ${yearSpan(offered)}, ${range(money(lowest), money(highest))}.${verdict}</p>`;
}

function hiddenVersionsHtml(car, offered) {
  const hidden = versionsOf(car).length - offered.length;
  if (!hidden && !isUnfiltered(car)) return "";
  const text = hidden ? `Показати ще ${hidden}, які не відповідають фільтрам` : "Лише ті, що відповідають фільтрам";
  return `<p class="vsum"><button type="button" class="linkb" data-pick-all>${text}</button></p>`;
}

export function versionPicker(car) {
  const offered = offeredVersions(car);
  const steps = VERSION_STEPS.map((step, i) => stepHtml(step, i, car, offered));
  return `<div class="vpicker">${summaryHtml(car, offered)}${steps.join("")}${hiddenVersionsHtml(car, offered)}</div>`;
}

/** The version that a press in the picker asks for; the same car when only the list has changed. */
export function pickedVersion(car, { pick, v: value, pickId, pickAll }) {
  if (pickId !== undefined) return carById(pickId);
  if (pickAll === undefined) return pickVersion(offeredVersions(car), car, pick, value);
  unfilteredModel = isUnfiltered(car) ? null : modelKey(car);
  return car;
}
