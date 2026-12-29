// The version picker of the card: generation, then modification, then year (see logic/versions.ts).
import type { Car, Fuel } from "../../types.ts";
import { FUELS } from "../../data/labels.ts";
import { average, groupBy, minBy } from "../../logic/numbers.ts";
import { modelKey, pickVersion, VERSION_STEPS, versionsForStep, type VersionStep } from "../../logic/versions.ts";
import { catalogFilter, costOf, state, versionsOf } from "../../store.ts";
import { chevron } from "../dom.ts";
import { money, perPeriodText, periodMoney } from "../money.ts";
import { modificationText } from "../names.ts";
import { escapeHtml, yearSpan } from "../text.ts";

const STEP_NAMES: Record<VersionStep, string> = { generation: "Покоління", modification: "Модифікація", year: "Рік" };
const LONG_LIST = 8; // more modifications get fuel headings
const FUEL_ORDER: Fuel[] = ["petrol", "lpg", "diesel", "hybrid", "phev", "ev"];

/** «Показати ще …» was pressed for this model: the versions that the filters hide are shown too. */
let unfilteredModel: string | null = null;

const isUnfiltered = (car: Car) => unfilteredModel === modelKey(car);

function offeredVersions(car: Car) {
  const versions = versionsOf(car);
  if (isUnfiltered(car)) return versions;
  const fits = catalogFilter();
  return versions.filter((other) => other === car || fits(other));
}

const cheapestToOwn = (cars: Car[]) => minBy(cars, (car) => costOf(car).total);
const oldest = (cars: Car[]) => minBy(cars, ({ year }) => year);

// ---- order and names of the choices ----

interface Choice {
  value: string;
  cars: Car[];
}

const yearsMiddle = (cars: Car[]) => {
  const years = cars.map(({ year }) => year);
  return average(Math.min(...years), Math.max(...years));
};

const ORDER: Record<VersionStep, (versions: Car[]) => (a: Choice, b: Choice) => number> = {
  // by the middle of the years, so that «I 2004–2010» comes before «II 2004–2013»
  generation: (versions) => {
    const middles = new Map(
      [...groupBy(versions, ({ generation }) => generation)].map(([k, v]) => [k, yearsMiddle(v)])
    );
    return (a, b) => middles.get(a.value)! - middles.get(b.value)! || a.value.localeCompare(b.value);
  },
  modification: () => (a, b) => {
    const [first, second] = [oldest(a.cars), oldest(b.cars)];
    const fuels = FUEL_ORDER.indexOf(first.fuel) - FUEL_ORDER.indexOf(second.fuel);
    return fuels || first.hp - second.hp || a.value.localeCompare(b.value);
  },
  year: () => (a, b) => Number(a.value) - Number(b.value)
};

/** Versions without a generation next to generations with names. */
function namelessGeneration(cars: Car[], offered: Car[]) {
  const named = offered.filter(({ generation }) => generation).map(({ year }) => year);
  const years = cars.map(({ year }) => year);
  if (named.length && Math.min(...years) > Math.max(...named)) return "Новіше";
  return named.length && Math.max(...years) < Math.min(...named) ? "Старіше" : "Інші";
}

// ---- HTML ----

/** The years as buttons; what the chosen year costs is above the picker. */
function yearChoice(choices: Choice[], car: Car) {
  const button = (version: Car) => {
    const { year, price } = version;
    const title = `${year}: ціна ${money(price)}, ${periodMoney(costOf(version).total)} ${perPeriodText()}`;
    return `<button type="button" data-pick="year" data-v="${year}" aria-pressed="${year === car.year}" title="${title}">${year}</button>`;
  };
  const buttons = choices.map(({ cars }) => button(oldest(cars)));
  return `<div class="years"><span class="lbl" id="yearsLbl">Рік випуску</span><div class="yrow" role="group" aria-labelledby="yearsLbl">${buttons.join("")}</div></div>`;
}

function choiceList(
  stepKey: VersionStep,
  choices: Choice[],
  { car, offered, siblings }: { car: Car; offered: Car[]; siblings: Car[] }
) {
  const isGeneration = stepKey === "generation";
  const { valueOf } = VERSION_STEPS.find(({ key }) => key === stepKey)!;
  const nameOf = ({ value, cars }: Choice) =>
    isGeneration ? value || namelessGeneration(cars, offered) : modificationText(oldest(cars), siblings);
  const generationYears = ({ value }: Choice) =>
    isGeneration ? `<small>${yearSpan(versionsOf(car).filter(({ generation }) => generation === value))}</small>` : "";

  const isCurrent = ({ value }: Choice) => value === valueOf(car);
  const current = choices.find(isCurrent)!;
  const fuelOf = ({ cars }: Choice) => oldest(cars).fuel;
  const hasFuelHeads = choices.length > LONG_LIST && new Set(choices.map(fuelOf)).size > 1;

  const button = (choice: Choice, i: number) => {
    const isFuelFirst = hasFuelHeads && (i === 0 || fuelOf(choices[i - 1]) !== fuelOf(choice));
    const head = isFuelFirst ? `<span class="vgrp">${FUELS[fuelOf(choice)]}</span>` : "";
    const lowest = periodMoney(costOf(cheapestToOwn(choice.cars)).total);
    return `${head}<button type="button" data-pick="${stepKey}" data-v="${escapeHtml(choice.value)}" aria-pressed="${isCurrent(choice)}" title="від ${lowest} ${perPeriodText()}">${escapeHtml(nameOf(choice))}${generationYears(choice)}</button>`;
  };
  // each step is one line with the current choice; a press opens the full list
  return (
    `<details class="vsel"><summary><span class="vsl">${STEP_NAMES[stepKey]}</span>` +
    `<span class="vsv">${escapeHtml(nameOf(current))}${generationYears(current)}</span>` +
    `<span class="vsn">${choices.length}</span>${chevron()}</summary>` +
    `<div class="chips vpick${hasFuelHeads ? " vgrouped" : ""}"><span class="lbl">${STEP_NAMES[stepKey]}</span>${choices.map(button).join("")}</div></details>`
  );
}

function stepHtml({ key, valueOf }: (typeof VERSION_STEPS)[number], stepIndex: number, car: Car, offered: Car[]) {
  const values = new Set(offered.map(valueOf));
  // a lone modification, or a lone generation without a name, has nothing to pick
  if (values.size === 1 && (key === "modification" || (key === "generation" && values.has("")))) return "";
  const siblings = versionsForStep(offered, car, stepIndex);
  const choices = [...groupBy(siblings, valueOf)].map(([value, cars]) => ({ value, cars }));
  choices.sort(ORDER[key](versionsOf(car)));
  if (key !== "year") return choiceList(key, choices, { car, offered, siblings });
  return choices.length > 1 ? yearChoice(choices, car) : ""; // the only year is in the card's heading
}

function hiddenVersionsHtml(car: Car, offered: Car[]) {
  const hidden = versionsOf(car).length - offered.length;
  if (!hidden && !isUnfiltered(car)) return "";
  const text = hidden ? `Показати ще ${hidden}, які не відповідають фільтрам` : "Лише ті, що відповідають фільтрам";
  return `<p class="vsum"><button type="button" class="linkb" data-pick-all>${text}</button></p>`;
}

export function versionPicker(car: Car) {
  const offered = offeredVersions(car);
  const steps = VERSION_STEPS.map((step, i) => stepHtml(step, i, car, offered)).join("");
  const content = steps + hiddenVersionsHtml(car, offered);
  return content && `<div class="vpicker">${content}</div>`; // a model with one version has nothing to pick
}

/** The version that a press in the picker asks for; the same car when only the list has changed. */
export function pickedVersion(car: Car, { pick, v: value, pickAll }: DOMStringMap) {
  if (pickAll === undefined) return pickVersion(offeredVersions(car), car, pick as VersionStep, value!);
  unfilteredModel = isUnfiltered(car) ? null : modelKey(car);
  return car;
}
