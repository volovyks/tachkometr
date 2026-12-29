// What the card of a car shows: the cost, what it is made of, the car's data, a link to AUTO.RIA and similar cars.
import type { HelpTopic } from "../help-texts.ts";
import type { Car, Drive, Fuel } from "../../types.ts";
import { classLabel, DRIVES } from "../../data/labels.ts";
import { riaLink } from "../../data/links.ts";
import {
  type Cost,
  type CostPart,
  electricShare,
  HIDDEN_PARTS,
  LPG,
  lpgSaving,
  lpgUse,
  POCKET_PARTS,
  realFuelUse
} from "../../logic/cost.ts";
import { sum } from "../../logic/numbers.ts";
import { similarCars } from "../../logic/similar.ts";
import { costOf, state, terms } from "../../store.ts";
import { carIcon } from "../car-icon.ts";
import { fuelHtml } from "../car-html.ts";
import { colorChip, COST_PART_VIEW, costBar } from "../cost-parts.ts";
import { helpButton, icon } from "../dom.ts";
import { money, perPeriodSuffix, perPeriodText, periodMoney, priceText } from "../money.ts";
import { engineLine, fuelName, modelName, modelYearName, modificationText } from "../names.ts";
import { rangesText } from "../range.ts";
import { DASH, escapeHtml, MINUS, plainNumber, roundTo, yearsText } from "../text.ts";
import { tagEditor } from "./tags.ts";
import { cardSection } from "./sections.ts";
import { versionPicker } from "./version-picker.ts";

const TENTH = 0.1;
const SIMILAR_CARS = 5;
const ICON_SCALE = 1.9;

// ---- what the cost is made of ----

/** The line under a part of the cost: what it is made of, so that no sum is shown twice in the card. */
const PART_DETAILS: Partial<Record<CostPart, (cost: Cost, car: Car) => string>> = {
  upkeep: ({ repairs, servicing, tyres, lpgService }) =>
    [
      `ремонти ${periodMoney(repairs)}`,
      `ТО ${periodMoney(servicing)}`,
      `шини ${periodMoney(tyres)}`,
      lpgService > 0 && `ГБО ${periodMoney(lpgService)}`
    ]
      .filter(Boolean)
      .join(" · "),
  fees: ({ insurance, casco, luxuryTax, parking }) =>
    [
      `ОСЦПВ ${periodMoney(insurance)}`,
      casco > 0 && `КАСКО ${periodMoney(casco)}`,
      luxuryTax > 0 && `податок на розкіш ${periodMoney(luxuryTax)}`,
      parking > 0 && `паркування й інше ${periodMoney(parking)}`
    ]
      .filter(Boolean)
      .join(" · "),
  depreciation: ({ endValue, depreciationRate }, car) => {
    const percent = plainNumber(roundTo(depreciationRate * 100, TENTH));
    return `${priceText(car)} зараз, ${money(endValue)} через ${yearsText(terms().years)}: дешевшає на ${percent}% на рік`;
  },
  oneOff: ({ buying, pensionLevy, selling }) => {
    const levy = pensionLevy > 0 ? ` (зокрема пенсійний збір ${money(pensionLevy)})` : "";
    return `купівля ${money(buying)}${levy} + продаж ${money(selling)}, один раз, розкладено на ${yearsText(terms().years)}`;
  }
};

const percentOfTotal = (amount: number, { total }: Cost) => (total > 0 ? Math.round((amount / total) * 100) : 0);

/** «?» goes to the next line only together with the last word. */
function withHelp(name: string, topic: HelpTopic) {
  const lastWord = name.lastIndexOf(" ") + 1;
  return `${name.slice(0, lastWord)}<span class="nowrap">${name.slice(lastWord)}${helpButton(topic)}</span>`;
}

function partRow(part: CostPart, car: Car) {
  const cost = costOf(car);
  const { name, help } = COST_PART_VIEW[part];
  const topic = part === "energy" && (car.fuel === "ev" || car.fuel === "phev") ? "energyEv" : help;
  const details = PART_DETAILS[part]?.(cost, car);
  return (
    `<li>${colorChip(part)}<span>${withHelp(name, topic)}</span>` +
    `<span class="amt">${periodMoney(cost[part])}</span>` +
    `${details ? `<span class="part">${details}</span>` : ""}</li>`
  );
}

interface PartGroup {
  className: string;
  title: string;
  note?: string;
  parts: readonly CostPart[];
}

function partGroup({ className, title, note = "", parts }: PartGroup, car: Car) {
  const total = periodMoney(sum(parts.map((part) => costOf(car)[part])));
  const noteHtml = note && `<span class="rsub">${note}</span>`;
  return (
    `<h5 class="rgrp ${className}"><span>${title}</span><span class="amt">${total}</span>${noteHtml}</h5>` +
    `<ul class="rows">${parts.map((part) => partRow(part, car)).join("")}</ul>`
  );
}

const PART_GROUPS: PartGroup[] = [
  { className: "pocket", title: "З кишені", parts: POCKET_PARTS },
  {
    className: "hidden",
    title: "Невидимі",
    note: "авто дешевшає, а гроші в ньому не заробляють",
    parts: HIDDEN_PARTS
  }
];

const NO_LPG: Partial<Record<Fuel, string>> = {
  diesel: "дизель",
  hybrid: "гібриди",
  phev: "плагін-гібриди",
  ev: "електромобілі"
};

/** What LPG saves on fuel, or why it does not fit the car; nothing when the visitor drives without it. */
function lpgText(car: Car) {
  const { gbo, years } = terms();
  if (gbo === LPG.none) return "";
  if (car.fuel === "lpg") return "вже на газі";
  const unfit = NO_LPG[car.fuel];
  if (unfit) return `не ставиться на ${unfit}`;
  const { fuel, service, install, perYear, total, paybackYears } = lpgSaving(car, terms());
  const running = `газ дешевший на ${money(fuel)}/рік, обслуговування ${MINUS}${money(service)}/рік`;
  if (gbo === LPG.installed)
    return `${running} → ${perYear >= 0 ? `заощаджуєте ${money(perYear)}` : `дорожче на ${money(-perYear)}`} на рік`;
  const start = `${running}, установка ${money(install)} → за ${yearsText(years)} `;
  if (total >= 0) return `${start}заощадите ${money(total)}`;
  const payback = perYear > 0 ? `окупиться за ≈${plainNumber(roundTo(paybackYears, TENTH))} р.` : "не окупиться";
  return `${start}${MINUS}${money(-total)}, ${payback}`;
}

const priceSourceText = ({ priceNote, estimated: isEstimated }: Car) =>
  priceNote &&
  `Ціна: AUTO.RIA, ${priceNote}.${isEstimated ? " Витрату енергії, ремонти й знецінення оцінено за класом авто." : ""}`;

/** Nothing for a car that does not drive. */
const perKmHtml = ({ perKm }: Cost) =>
  perKm === null ? "" : `<p class="perkm"><span>Один кілометр</span><span class="amt">${money(perKm, 2)}</span></p>`;

function costHtml(car: Car) {
  const cost = costOf(car);
  const bar = costBar(cost, (part, text) => `${text} (${percentOfTotal(cost[part], cost)}%)`);
  const lpg = lpgText(car);
  const note = car.note || priceSourceText(car);
  return (
    `<div class="rbar">${bar}</div>` +
    PART_GROUPS.map((group) => partGroup(group, car)).join("") +
    perKmHtml(cost) +
    (lpg && `<p class="gborow"><strong>ГБО${helpButton("gbo")}</strong> ${lpg}</p>`) +
    (note && `<p class="notes">${escapeHtml(note)}</p>`)
  );
}

// ---- the car's data ----

const withUnit = (value: number, unit: string) => (value > 0 ? `${plainNumber(value)}${unit}` : DASH);

const USE_NAMES: Partial<Record<Fuel, string>> = { ev: "Споживання", phev: "Бензин / електрика" };

function useText(car: Car) {
  const { fuel, use, electricUse } = car;
  if (fuel === "ev") return `${plainNumber(use)} кВт·год/100 км`;
  if (fuel === "phev") {
    const share = Math.round(electricShare(car, terms()) * 100);
    return `${plainNumber(use)} л + ${plainNumber(electricUse)} кВт·год, ${share}% на електриці`;
  }
  if (fuel === "petrol" && terms().gbo !== LPG.none)
    return `${plainNumber(use)} л бензину; на газі ≈${plainNumber(roundTo(lpgUse(car, terms()), TENTH))} л/100 км`;
  const real = realFuelUse(car, terms());
  if (real === use) return `${plainNumber(use)} л/100 км`;
  return `${plainNumber(roundTo(real, TENTH))} л/100 км (у паспорті ${plainNumber(use)})`;
}

const POWER = /,?\s*\d+(?:\s*[–-]\s*\d+)?\s*к\.\s*с\.?/g;

/**
 * What the engine is, when it says more than the version's name in the heading: «2.0 турбо бензин, 8-ст. автомат» for «2.0T».
 * Power is in the heading, so it is cut out.
 */
function engineText({ engine, modification }: Car) {
  const text = engine.replace(POWER, "").trim();
  return text.toLowerCase() === modification.toLowerCase() ? "" : text;
}

interface Spec {
  name: string;
  value: string;
  help?: HelpTopic | false;
}

/** What the heading says (the brand, power, the gearbox) is not repeated here. */
function specRows(car: Car): Spec[] {
  const { acceleration, fuel, drive, battery, range } = car;
  const engine = engineText(car);
  const isElectric = fuel === "ev";
  const rangeText = isElectric ? rangesText(car) : `${range} км${fuel === "phev" ? " на електриці" : ""}`;
  return [
    { name: "0–100 км/год", value: withUnit(acceleration, " с") },
    {
      name: USE_NAMES[fuel] ?? "Витрата пального",
      value: useText(car),
      help: "cons"
    },
    { name: "Привід", value: DRIVES[drive as Drive] ?? DASH },
    engine && { name: "Двигун", value: engine },
    battery > 0 && { name: "Батарея", value: withUnit(battery, " кВт·год") },
    range > 0 && { name: "Запас ходу", value: rangeText, help: isElectric && "range" },
    { name: "Кліренс", value: withUnit(car.clearance, " мм") },
    { name: "Місць", value: withUnit(car.seats, "") },
    { name: "Довжина", value: withUnit(car.lengthM, " м") }
  ].filter(Boolean) as Spec[];
}

const specRow = ({ name, value, help }: Spec) =>
  `<li>${name}${help ? helpButton(help) : ""}<strong>${escapeHtml(value)}</strong></li>`;

// ---- the link to AUTO.RIA ----

const OUTSIDE_ICON =
  '<svg class="i" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3H3.5A.5.5 0 0 0 3 3.5v9a.5.5 0 0 0 .5.5h9a.5.5 0 0 0 .5-.5V10M9 3h4v4M13 3 7.5 8.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function linkHtml(car: Car) {
  const link = riaLink(car);
  if (!link) return "";
  const { url, text } = link;
  return `<a class="rialink" href="${escapeHtml(url)}" target="_blank" rel="noopener" title="${escapeHtml(text)}"><span>AUTO.RIA</span>${OUTSIDE_ICON}</a>`;
}

// ---- the top of the card ----

/** Stays at the top while the card is scrolled and shrinks a little (--shrink, see card.ts). */
const headingHtml = (car: Car) =>
  `<div class="head">${carIcon(car, { scale: ICON_SCALE })}<h3 id="dtTitle"><span class="nmtext">${escapeHtml(modelYearName(car))}</span>` +
  `<span class="dtsub">${escapeHtml(engineLine(car))}</span></h3>` +
  `<button type="button" class="dtx" data-dt-close aria-label="Закрити" title="Закрити (Esc)">${icon("x")}</button></div>` +
  `<div class="tags"><span class="tag">${classLabel(car)}</span><span class="tag">${fuelHtml(car.fuel, fuelName(car))}</span></div>`;

/** Two sums and nothing else: what the car takes from its owner, and what it sells for. */
const totalHtml = (car: Car) =>
  `<div class="resn"><p class="big">${periodMoney(costOf(car).total)} <span class="per">витрат ${perPeriodText()}</span></p>` +
  `<p class="market"><span><b>${priceText(car)}</b> ціна на ринку</span>${linkHtml(car)}</p></div>`;

function actionsHtml({ id, starred }: Car) {
  const compare = starred
    ? { className: "cmpb on", title: "Прибрати цю версію з порівняння", image: "x", text: "Прибрати з порівняння" }
    : { className: "cmpb", title: "Додати цю версію до порівняння", image: "scales", text: "Додати до порівняння" };
  return (
    `<div class="dtacts"><button type="button" class="${compare.className}" data-star="${escapeHtml(id)}" aria-pressed="${starred}" title="${compare.title}">${icon(compare.image)}<span>${compare.text}</span></button>` +
    `<button type="button" class="shareb dtsh" data-share-car="${escapeHtml(id)}" title="Надіслати цю версію з її вартістю">${icon("share")}<span class="cl">Поділитися</span></button></div>`
  );
}

// ---- similar cars ----

function similarRow(car: Car) {
  return (
    `<li class="mrow"><button type="button" class="row" data-select="${escapeHtml(car.id)}"><span class="nm">${carIcon(car)}${escapeHtml(modelName(car))}` +
    `<span class="yr">${car.year}</span><span class="meta">${escapeHtml(modificationText(car))}</span></span></button>` +
    `<span class="price">${periodMoney(costOf(car).total)}<small>${perPeriodSuffix()}</small><small class="buy">${priceText(car)} покупка</small></span></li>`
  );
}

function similarHtml(car: Car) {
  const cars = similarCars(car, state.cars, SIMILAR_CARS);
  if (!cars.length) return "";
  return `<ul class="list simlist">${cars.map(similarRow).join("")}</ul>`;
}

// ---- the whole card ----

const specsHtml = (car: Car) => `<ul class="specs">${specRows(car).map(specRow).join("")}</ul>`;

export function cardHtml(car: Car) {
  const similar = similarHtml(car);
  return (
    // first choose a version, then add it: the buttons go under the picker
    `${headingHtml(car)}<div class="dtl">${totalHtml(car)}${versionPicker(car)}${actionsHtml(car)}</div>` +
    cardSection({ name: "cost", image: "wallet", title: "Скільки коштує", help: helpButton("total") }, costHtml(car)) +
    cardSection({ name: "specs", image: "table", title: "Характеристики" }, specsHtml(car)) +
    (similar && cardSection({ name: "similar", image: "car", title: "Схожі авто" }, similar)) +
    tagEditor(car)
  );
}
