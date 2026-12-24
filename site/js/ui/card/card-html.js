// What the card of a car shows: the cost, what it is made of, the car's data, links and similar cars.
import { BRAND_COUNTRY, COUNTRIES } from "../../data/brands.js";
import { classLabel, DRIVES, GEARBOXES } from "../../data/labels.js";
import { riaLinks } from "../../data/links.js";
import {
  electricShare,
  HIDDEN_PARTS,
  LPG,
  lpgSaving,
  lpgUse,
  MONTHS_IN_YEAR,
  POCKET_PARTS,
  realFuelUse
} from "../../logic/cost.js";
import { sum } from "../../logic/numbers.js";
import { similarCars } from "../../logic/similar.js";
import { costOf, state, terms } from "../../store.js";
import { carIcon } from "../car-icon.js";
import { fuelHtml } from "../car-html.js";
import { colorChip, COST_PART_VIEW, costBar } from "../cost-parts.js";
import { helpButton, icon } from "../dom.js";
import { isMonthly, money, perPeriodSuffix, perPeriodText, periodMoney, priceText } from "../money.js";
import { fuelName, modelName, modelYearName, modificationText, versionText } from "../names.js";
import { rangesText } from "../range.js";
import { DASH, escapeHtml, MINUS, plainNumber, roundTo, yearsText } from "../text.js";
import { tagEditor } from "./tags.js";
import { cardSection } from "./sections.js";
import { versionPicker } from "./version-picker.js";

const TENTH = 0.1;
const SIMILAR_CARS = 5;
const ICON_SCALE = 1.9;

const estimated = (isEstimated) =>
  isEstimated
    ? ' <a class="est" href="#how-data" data-howlink="data" title="Пораховано за загальним правилом, а не за даними цієї моделі. Натисніть, щоб дізнатися більше">оцінка</a>'
    : "";

// ---- what the cost is made of ----

/** The line under a part of the cost: what it is made of, so that no sum is shown twice in the card. */
const PART_DETAILS = {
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
    const price = priceText(car) + (car.priceChecked ? "" : " (орієнтовна)");
    const percent = plainNumber(roundTo(depreciationRate * 100, TENTH));
    return `${price} зараз, ${money(endValue)} через ${yearsText(terms().years)}: дешевшає на ${percent}% на рік`;
  },
  oneOff: ({ buying, pensionLevy, selling }) => {
    const levy = pensionLevy > 0 ? ` (зокрема пенсійний збір ${money(pensionLevy)})` : "";
    return `купівля ${money(buying)}${levy} + продаж ${money(selling)}, один раз, розкладено на ${yearsText(terms().years)}`;
  }
};
const ESTIMATED_PARTS = ["upkeep", "depreciation"];

const percentOfTotal = (amount, { total }) => (total > 0 ? Math.round((amount / total) * 100) : 0);

function partRow(part, car) {
  const cost = costOf(car);
  const { name, help } = COST_PART_VIEW[part];
  const topic = part === "energy" && (car.fuel === "ev" || car.fuel === "phev") ? "energyEv" : help;
  const details = PART_DETAILS[part]?.(cost, car);
  const mark = estimated(car.estimated && ESTIMATED_PARTS.includes(part));
  return (
    `<li>${colorChip(part)}<span>${name}${helpButton(topic)}</span>` +
    `<span class="amt">${periodMoney(cost[part])}<span class="pct">${percentOfTotal(cost[part], cost)}%</span></span>` +
    `${details ? `<span class="part">${details}${mark}</span>` : ""}</li>`
  );
}

function partGroup({ className, title, note = "", parts }, car) {
  const total = periodMoney(sum(parts.map((part) => costOf(car)[part])));
  const noteHtml = note && `<span class="rsub">${note}</span>`;
  return (
    `<h5 class="rgrp ${className}"><span>${title}</span><span class="amt">${total}</span>${noteHtml}</h5>` +
    `<ul class="rows">${parts.map((part) => partRow(part, car)).join("")}</ul>`
  );
}

const PART_GROUPS = [
  { className: "pocket", title: "З кишені", parts: POCKET_PARTS },
  {
    className: "hidden",
    title: "Невидимі",
    note: "авто дешевшає, а гроші в ньому не заробляють",
    parts: HIDDEN_PARTS
  }
];

/** What LPG saves on fuel, or why it does not fit the car; nothing when the visitor drives without it. */
function lpgText(car) {
  const { gbo, years } = terms();
  if (gbo === LPG.none) return "";
  if (car.fuel === "lpg") return "вже на газі";
  const unfit = { diesel: "дизель", hybrid: "гібриди", phev: "плагін-гібриди", ev: "електромобілі" }[car.fuel];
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

const priceSourceText = ({ priceNote, estimated: isEstimated }) =>
  priceNote && `Ціна: AUTO.RIA, ${priceNote}.${isEstimated ? " Витрати оцінено за класом авто." : ""}`;

function costHtml(car) {
  const cost = costOf(car);
  const bar = costBar(cost, (part, text) => `${text} (${percentOfTotal(cost[part], cost)}%)`);
  const lpg = lpgText(car);
  const note = car.note || priceSourceText(car);
  return (
    `<div class="rbar">${bar}</div>` +
    PART_GROUPS.map((group) => partGroup(group, car)).join("") +
    (lpg && `<p class="gborow"><strong>ГБО${helpButton("gbo")}</strong> ${lpg}</p>`) +
    (note && `<p class="notes">${escapeHtml(note)}</p>`)
  );
}

// ---- the car's data ----

const withUnit = (value, unit) => (value > 0 ? `${plainNumber(value)}${unit}` : DASH);

const USE_NAMES = { ev: "Споживання", phev: "Бензин / електрика" };

function useText(car) {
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
const GEARBOX = /механ|автомат|робот|варіат|dsg|cvt|ст\./i;

/** Power has a row of its own, so it is cut out of the engine: «1.4 бензин 75–122 к.с.» next to «90 к.с.» only confuses. */
const engineText = ({ engine, hp }) => (hp > 0 ? engine.replace(POWER, "").trim() : engine) || DASH;

function specRows(car) {
  const { hp, acceleration, fuel, estimated: isEstimated, drive, gearbox, engine, battery, range } = car;
  const isElectric = fuel === "ev";
  const rangeText = isElectric ? rangesText(car) : `${range} км${fuel === "phev" ? " на електриці" : ""}`;
  return [
    { name: "Потужність", value: withUnit(hp, " к.с.") },
    { name: "0–100 км/год", value: withUnit(acceleration, " с") },
    {
      name: USE_NAMES[fuel] ?? "Витрата пального",
      value: useText(car),
      help: "cons",
      isEstimated
    },
    { name: "Привід", value: DRIVES[drive] ?? DASH },
    !GEARBOX.test(engine) && { name: "Коробка", value: GEARBOXES[gearbox] ?? DASH },
    { name: "Двигун", value: engineText(car) },
    battery > 0 && { name: "Батарея", value: withUnit(battery, " кВт·год") },
    range > 0 && { name: "Запас ходу", value: rangeText, help: isElectric && "range" },
    { name: "Кліренс", value: withUnit(car.clearance, " мм") },
    { name: "Місць", value: withUnit(car.seats, "") },
    { name: "Довжина", value: withUnit(car.lengthM, " м") },
    { name: "Марка", value: `${car.brand} (${COUNTRIES[BRAND_COUNTRY[car.brand]]})` }
  ].filter(Boolean);
}

const specRow = ({ name, value, help, isEstimated }) =>
  `<li>${name}${help ? helpButton(help) : ""}<strong>${escapeHtml(value)}${estimated(isEstimated)}</strong></li>`;

// ---- links ----

const OUTSIDE_ICON =
  '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3H3.5A.5.5 0 0 0 3 3.5v9a.5.5 0 0 0 .5.5h9a.5.5 0 0 0 .5-.5V10M9 3h4v4M13 3 7.5 8.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const SEARCH_ICON =
  '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.25" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="m10.2 10.2 3.3 3.3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';

const outsideLink = (url, content) => `<a href="${escapeHtml(url)}" target="_blank" rel="noopener">${content}</a>`;

/** The generation in brackets is written differently everywhere, so the search goes without it. */
const googleUrl = ({ name, generation, year }) => {
  const query = `${name.replace(`(${generation})`, "")} ${year}`.replace(/\s+/g, " ").trim();
  return `https://www.google.com/search?q=${encodeURIComponent(query)}`;
};

const linksHtml = (car) =>
  riaLinks(car)
    .map(({ url, text }) => outsideLink(url, escapeHtml(text) + OUTSIDE_ICON))
    .join("") + outsideLink(googleUrl(car), `${SEARCH_ICON}Пошук у Google`);

// ---- the top of the card ----

const closeButton = (className, title = "") =>
  `<button type="button" class="${className}" data-dt-close aria-label="Закрити"${title && ` title="${title}"`}>${icon("x")}</button>`;

function headingHtml(car) {
  const version = versionText(car);
  return (
    `<div class="dtbar"><span class="dtbn">${escapeHtml(modelYearName(car))}</span>${closeButton("dtx")}</div>` +
    closeButton("dtx2", "Закрити (Esc)") +
    `<div class="head">${carIcon(car, { scale: ICON_SCALE })}<div><h3 id="dtTitle"><span class="nmtext">${escapeHtml(modelYearName(car))}</span>` +
    `${version && `<span class="dtsub">${escapeHtml(version)}</span>`}</h3>` +
    `<div class="tags"><span class="tag">${classLabel(car)}</span><span class="tag">${fuelHtml(car.fuel, fuelName(car))}</span></div></div></div>`
  );
}

function totalHtml(car) {
  const { total, perKm } = costOf(car);
  const other = isMonthly() ? `${money(total)} на рік` : `${money(total / MONTHS_IN_YEAR)} на місяць`;
  const perKmText = perKm === null ? "" : `, ${money(perKm, 2)} за км`;
  return `<div class="resn"><p class="big">${periodMoney(total)} <span class="per">${perPeriodText()}</span></p><p class="sub">${other}${perKmText}.</p></div>`;
}

function actionsHtml({ id, starred }) {
  const compare = starred
    ? { className: "cmpb on", title: "Прибрати цю версію з порівняння", image: "x", text: "Прибрати з порівняння" }
    : { className: "cmpb", title: "Додати цю версію до порівняння", image: "scales", text: "Додати до порівняння" };
  return (
    `<div class="dtacts"><button type="button" class="${compare.className}" data-star="${escapeHtml(id)}" aria-pressed="${starred}" title="${compare.title}">${icon(compare.image)}<span>${compare.text}</span></button>` +
    `<button type="button" class="shareb dtsh" data-share-car="${escapeHtml(id)}" title="Надіслати цю версію з її вартістю">${icon("share")}<span class="cl">Поділитися</span></button></div>`
  );
}

// ---- similar cars ----

function similarRow(car) {
  return (
    `<li class="mrow"><button type="button" class="row" data-select="${escapeHtml(car.id)}"><span class="nm">${carIcon(car)}${escapeHtml(modelName(car))}` +
    `<span class="yr">${car.year}</span><span class="meta">${escapeHtml(modificationText(car))}</span></span></button>` +
    `<span class="price">${periodMoney(costOf(car).total)}<small>${perPeriodSuffix()}</small><small class="buy">${priceText(car)} покупка</small></span></li>`
  );
}

function similarHtml(car) {
  const cars = similarCars(car, state.cars, SIMILAR_CARS);
  if (!cars.length) return "";
  return (
    '<p class="sub simsub">Той самий тип кузова, близькі за ціною, розміром і потужністю.</p>' +
    `<ul class="list simlist">${cars.map(similarRow).join("")}</ul>`
  );
}

// ---- the whole card ----

const specsHtml = (car) =>
  `<ul class="specs">${specRows(car).map(specRow).join("")}</ul><p class="links">${linksHtml(car)}</p>`;

export function cardHtml(car) {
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
