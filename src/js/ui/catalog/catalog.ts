// The «Каталог» tab: the search, the filters and the list. A row is a model: the versions that pass the filters are folded into
// it, and it shows the best of them for the chosen order. The cars in the comparison are pinned above the list one by one.
import type { Car } from "../../types.ts";
import { classLabel } from "../../data/labels.ts";
import { isNamed } from "../../logic/search.ts";
import { chosenFilters } from "../../logic/filters.ts";
import { groupByModel } from "../../logic/versions.ts";
import {
  catalogFilter,
  costOf,
  currentSearch,
  modelCount,
  type Sort,
  starredCars,
  state,
  uniqueTags
} from "../../store.ts";
import { carIcon } from "../car-icon.ts";
import { classHtml, fuelHtml, removeButton, tagPills } from "../car-html.ts";
import { colorOf } from "../comparison-cars.ts";
import { $, chevron, icon, onPress } from "../dom.ts";
import { money, periodMoney, perPeriodSuffix, priceText } from "../money.ts";
import { fuelName, modelName, performanceText } from "../names.ts";
import { catalogOrder } from "../sort.ts";
import { isTabOpen } from "../tabs.ts";
import { counted, escapeHtml, NBSP, plural, type PluralForms, range, yearSpan } from "../text.ts";
import { onRender, render } from "../view.ts";
import { drawFilterBar, forgetLostTags, initFilters, resetText } from "./filters.ts";
import { drawSheet, initFilterSheet } from "./filter-sheet.ts";
import { PAGE, showFirstPage, showMoreModels, shownModels } from "./page.ts";
import { drawSearchBox, initSearchBox } from "./search-box.ts";

const VERSIONS: PluralForms = ["версія", "версії", "версій"];
const costText = (total: number) => periodMoney(total) + perPeriodSuffix();

/** The sum the list is sorted by goes first: the yearly cost, or the price of the car. */
function sumsHtml(price: string, cost: string) {
  const isByCost = ["pop", "total"].includes(state.filter.bsort);
  const [first, second] = isByCost ? [cost, `${price} покупка`] : [price, cost];
  return `<span class="price">${first}<small>${second}</small></span>`;
}

interface Row {
  car: Car;
  versions?: Car[];
  name: string;
  years: string | number;
  tags: string[];
  /** HTML; {years} in it: where a phone shows them. */
  meta: string;
  mark?: string;
  badge?: string;
}

function rowHtml({ car, versions, name, years, tags, meta, mark = "", badge = "" }: Row) {
  return (
    `<button type="button" class="row" data-edit="${escapeHtml(car.id)}">${mark}` +
    `<span class="nm">${carIcon(car, { versions })}<span class="nmt${badge && " marked"}">${escapeHtml(name)}</span>${badge}<span class="yr">${years}</span>${tagPills(tags)}` +
    `<span class="meta">${meta.replace("{years}", `<span class="yrm">${years} · </span>`)}</span></span></button>`
  );
}

// ---- pinned cars ----

function pinnedRow(car: Car) {
  const meta = [classLabel(car), fuelHtml(car.fuel, fuelName(car)), performanceText(car)].filter(Boolean).join(", ");
  const row = rowHtml({
    car,
    name: car.name,
    years: car.year,
    tags: car.tags,
    meta: `{years}${meta}`,
    mark: `<span class="dot" style="background:${colorOf(car)}"></span>`
  });
  return `<li class="starred">${row}${sumsHtml(priceText(car), costText(costOf(car).total))}${removeButton(car)}</li>`;
}

const ARROW = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

/** Neither the search nor the filters hide the pinned cars. */
function pinnedHtml(cars: Car[]) {
  if (!cars.length) return "";
  const go = `<button type="button" class="lgo" data-goto="compare"><span>До порівняння</span>${ARROW}</button>`;
  return (
    `<section class="picked" aria-label="У порівнянні"><h3>${icon("scales")}<span>У порівнянні</span><b>${cars.length}</b></h3>` +
    `<ul class="list">${cars.map(pinnedRow).join("")}</ul>${cars.length > 1 ? go : ""}</section>`
  );
}

// ---- models ----

/** Each part of the line is a span of its own; on a phone the ones with class "mx" are left out, so that the line fits. */
function metaHtml(parts: { html: string | 0; className?: string }[]) {
  return parts
    .filter(({ html }) => html)
    .map(({ html, className }, i) => {
      const comma = i ? "<i>, </i>" : "";
      return `<span class="mp${className ? ` ${className}` : ""}">${comma}${html}</span>`;
    })
    .join("");
}

function modelMeta(car: Car, versions: Car[]) {
  const fuels = [...new Set(versions.map((version) => fuelHtml(version.fuel, fuelName(version))))];
  const fuelsHtml = {
    html: fuels.join('<i class="fsep"> / </i>'),
    className: fuels.length > 1 ? "fmany" : "" // on a phone only the dots of several fuels are seen
  };
  if (versions.length === 1)
    return metaHtml([{ html: classHtml(car) }, fuelsHtml, { html: performanceText(car), className: "mx" }]);
  const power = versions.map(({ hp }) => hp).filter((hp) => hp > 0);
  return metaHtml([
    { html: counted(versions.length, VERSIONS), className: "mx" },
    { html: classHtml(car) },
    fuelsHtml,
    { html: power.length && `${range(Math.min(...power), Math.max(...power))} к.с.`, className: "mx" }
  ]);
}

/** The scales show that versions of this model are in the comparison. */
function comparisonBadge(versions: Car[]) {
  const { length } = versions.filter(({ starred }) => starred);
  if (!length) return "";
  const count = length > 1 ? NBSP + length : "";
  return `<span class="mst" title="У порівнянні: ${counted(length, VERSIONS)}">${icon("scales")}<span class="mstt">у порівнянні</span>${count}</span>`;
}

/** car: the best of the versions. */
interface Model {
  car: Car;
  versions: Car[];
}

function modelRow({ car, versions }: Model) {
  const prices = versions.map(({ price }) => price);
  const [lowest, highest] = [Math.min(...prices), Math.max(...prices)];
  const cost = costText(Math.min(...versions.map((version) => costOf(version).total)));
  const isOne = versions.length === 1;
  const row = rowHtml({
    car,
    versions,
    name: modelName(car),
    years: yearSpan(versions),
    tags: uniqueTags(versions.flatMap(({ tags }) => tags)),
    badge: comparisonBadge(versions),
    meta: `{years}${modelMeta(car, versions)}`
  });
  const price = isOne ? priceText(car) : (lowest === highest ? "" : "від ") + money(lowest);
  return `<li class="mrow">${row}${sumsHtml(price, isOne ? cost : `від ${cost}`)}</li>`;
}

/** The models with versions that pass the filters and the search, in the chosen order. */
function foundModels() {
  const order = catalogOrder();
  const search = currentSearch();
  const models = [...groupByModel(state.cars.filter(catalogFilter())).values()].map((versions) => ({
    car: versions.reduce((best, car) => (order(car, best) < 0 ? car : best)),
    versions
  }));
  // models with the words in their own name go first: «bmw 3» is a 3 Series, not an i3
  const namedFirst = (model: Model) => (search && !isNamed(model.car, search.query) ? 1 : 0);
  return models
    .map((model) => ({ ...model, place: namedFirst(model) }))
    .sort((a, b) => a.place - b.place || order(a.car, b.car));
}

// ---- the list ----

function emptyHtml() {
  const { q } = state.filter;
  const hasFilters = chosenFilters(state.filter).length > 0;
  const text = q
    ? `Немає авто за запитом «${escapeHtml(q)}»${hasFilters ? " з цими фільтрами" : ""}.`
    : "Немає авто з цими фільтрами.";
  return `<div class="lempty"><p class="sub">${text}</p><button type="button" class="btn" data-freset>${resetText()}</button></div>`;
}

function moreHtml(total: number) {
  const rest = total - shownModels();
  if (rest <= 0) return "";
  const shown = `показано ${shownModels()} з ${counted(total, ["моделі", "моделей", "моделей"])}`;
  return `<p class="more"><button type="button" class="btn" id="showMore">Показати ще ${Math.min(PAGE, rest)}${chevron()}</button> <span class="saved">${shown}</span></p>`;
}

let countHtml = "";

function drawCount(models: Model[]) {
  const all = modelCount();
  const count = models.length === all ? all : `${models.length} з ${all}`;
  const versions = counted(
    models.reduce((total, model) => total + model.versions.length, 0),
    VERSIONS
  );
  const html = `${count} ${plural(all, ["модель", "моделі", "моделей"])}<span class="cntv"> · ${versions}</span>`;
  // a live status is read aloud when it is written, so an equal one is not written again
  if (html !== countHtml) $("restCount").innerHTML = html;
  countHtml = html;
}

function drawList() {
  const pinned = starredCars().sort(catalogOrder());
  const models = foundModels();
  const isNarrowed = state.filter.q || chosenFilters(state.filter).length > 0;
  const heading =
    pinned.length && isNarrowed ? '<li class="lsep" aria-hidden="true"><span>Знайдені моделі</span></li>' : "";
  const rows = models.slice(0, shownModels()).map(modelRow).join("");
  drawCount(models);
  $("restList").innerHTML =
    `${pinnedHtml(pinned)}<ul class="list">${heading}${rows}</ul>` +
    (models.length ? moreHtml(models.length) : emptyHtml());
}

function drawCatalog() {
  $<HTMLSelectElement>("bsort").value = state.filter.bsort;
  $("bsortTotal").textContent = `Вартість${perPeriodSuffix()}`;
  if (!isTabOpen("browse")) return;
  forgetLostTags();
  drawFilterBar(drawSheet());
  drawSearchBox();
  drawList();
}

export function initCatalog() {
  initSearchBox();
  initFilters();
  initFilterSheet();
  $("bsort").addEventListener("change", ({ currentTarget }) => {
    state.filter.bsort = (currentTarget as HTMLSelectElement).value as Sort;
    showFirstPage();
    render();
  });
  onPress("#showMore", () => {
    showMoreModels();
    drawList();
  });
  onRender(drawCatalog);
}
