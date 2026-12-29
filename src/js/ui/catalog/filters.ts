// The filters of the catalog: chips with the number of models each would show, the chosen ones under the search box, resets.
import type { Body, Fuel, Size } from "../../types.ts";
import { POPULAR_BRANDS } from "../../data/brands.ts";
import {
  chosenFilters,
  failedFilters,
  FILTER_KEYS,
  type FilterKey,
  filterValues,
  NO_FILTERS
} from "../../logic/filters.ts";
import { fitsSearch } from "../../logic/search.ts";
import { modelKey } from "../../logic/versions.ts";
import { currentSearch, filterMoney, modelCount, state } from "../../store.ts";
import { silhouette } from "../car-icon.ts";
import { fuelHtml, tagColor } from "../car-html.ts";
import { $, chevron, icon, onPress, setText } from "../dom.ts";
import { counted, escapeHtml, plural, type PluralForms } from "../text.ts";
import { render } from "../view.ts";
import { filterNames } from "./filter-names.ts";
import { showFirstPage } from "./page.ts";
import { setSearch } from "./search-box.ts";

const TITLES: Record<FilterKey, string> = {
  year: "Рік випуску",
  fuel: "Пальне",
  body: "Кузов",
  size: "Розмір",
  brand: "Марка",
  price: "Ціна",
  acc: "0–100 км/год",
  tags: "Теги"
};
const CHIP_BOX: Partial<Record<FilterKey, string>> = { tags: "tagFilter" };
const chipBox = (key: FilterKey) => $(CHIP_BOX[key] ?? `${key}Filter`);
const MODELS: PluralForms = ["модель", "моделі", "моделей"];

/** By value: the models that a chip would show. */
type Options = Map<string, Set<string>>;

let areAllBrandsShown = false;

// ---- counting ----

/**
 * How many models each chip would show: those that pass the search and every filter but the chip's own. A model with versions
 * in two price bands counts in both. A set in the options is empty when the chip would show
 * nothing; matching is the number of models in the list.
 */
function countModels() {
  const money = filterMoney();
  const search = currentSearch();
  const options = Object.fromEntries(FILTER_KEYS.map((key) => [key, new Map()])) as unknown as Record<
    FilterKey,
    Options
  >;
  const matching = new Set<string>();
  for (const car of state.cars) {
    const values = filterValues(car, money);
    const failed = failedFilters(state.filter, values);
    const isFound = failed.length < 2 && fitsSearch(car, search);
    const model = modelKey(car);
    for (const key of FILTER_KEYS) {
      const isCounted = isFound && (!failed.length || failed[0] === key);
      for (const value of values[key]) {
        if (!options[key].has(value)) options[key].set(value, new Set());
        if (isCounted) options[key].get(value)!.add(model);
      }
    }
    if (isFound && !failed.length) matching.add(model);
  }
  return { options, matching: matching.size };
}

// ---- chips ----

/** Sizes the silhouettes on the body chips are drawn in, so that a van looks bigger than a sedan. */
const BODY_SIZE: Record<string, Size> = { offroad: "offroad", mpv: "large", pickup: "large" };
const BODY_ICON_SCALE = 0.75;

const CHIP_HTML: Partial<Record<FilterKey, (value: string, name: string) => string>> = {
  fuel: (value, name) => fuelHtml(value as Fuel, name),
  body: (value, name) => {
    const look = { body: value === "offroad" ? "suv" : (value as Body), size: BODY_SIZE[value] ?? "mid" };
    return silhouette(look, { scale: BODY_ICON_SCALE }) + name;
  },
  tags: (value, name) => `<i class="tdot" style="background:${tagColor(value)}"></i>${escapeHtml(name)}`
};

function chipHtml(key: FilterKey, value: string, name: string, count?: number) {
  const isChosen = state.filter[key].includes(value);
  const html = (CHIP_HTML[key] ?? ((_: string, text: string) => text))(value, name);
  const isEmpty = count === 0 && !isChosen;
  return (
    `<button type="button" data-f="${key}" data-v="${escapeHtml(value)}" aria-pressed="${isChosen}"${isEmpty ? ' class="zero"' : ""}>${html}` +
    `${count === undefined ? "" : `<small>${count}</small>`}</button>`
  );
}

function moreBrandsButton(hiddenCount: number) {
  const text = hiddenCount ? `+${counted(hiddenCount, ["марка", "марки", "марок"])}` : "Менше";
  return `<button type="button" class="more" data-more-brands>${text}${chevron({ isUp: !hiddenCount })}</button>`;
}

/** Without the options the chips have no numbers. */
function drawChips(key: FilterKey, names: Record<string, string>, options?: Options) {
  const values = Object.keys(names).filter((value) => !options || options.has(value));
  const isShown = (value: string) =>
    key !== "brand" || areAllBrandsShown || POPULAR_BRANDS.includes(value) || state.filter.brand.includes(value);
  const shown = values.filter(isShown);
  const chips = shown.map((value) => chipHtml(key, value, names[value], options?.get(value)!.size));
  chipBox(key).innerHTML =
    `<span class="lbl">${TITLES[key]}</span><button type="button" data-f="${key}" data-v="all" aria-pressed="${!state.filter[key].length}">Усі</button>` +
    chips.join("") +
    (key === "brand" ? moreBrandsButton(values.length - shown.length) : "");
}

/** Everything in the filter sheet. */
export function drawFilters() {
  const names = filterNames();
  const { options, matching } = countModels();
  for (const key of FILTER_KEYS) {
    if (key === "tags" && !options.tags.size) $("tagFilter").innerHTML = "";
    else drawChips(key, names[key], options[key]);
  }
  const chosenCount = chosenFilters(state.filter).length;
  const all = modelCount();
  if (chosenCount) $("filterCount").textContent = `вибрано ${chosenCount} · ${matching} з ${all}`;
  else {
    const count = state.filter.q ? `${matching} з ${all}` : `усі ${all}`;
    $("filterCount").textContent = `${count} ${plural(all, MODELS)}`;
  }
  $("fdone").textContent = `Показати ${counted(matching, MODELS)}`;
}

// ---- what stands outside the sheet ----

/** A reset button says what it clears. */
export function resetText() {
  const hasFilters = chosenFilters(state.filter).length > 0;
  if (hasFilters && state.filter.q) return "Скинути фільтри й пошук";
  return state.filter.q ? "Скинути пошук" : "Скинути фільтри";
}

function drawResets(hasFilters: boolean, hasSearch: boolean) {
  for (const button of document.querySelectorAll<HTMLElement>("[data-freset]")) {
    const isInSheet = Boolean(button.closest(".fdone")); // it leaves the search as it is
    button.hidden = isInSheet ? !hasFilters : !hasFilters && !hasSearch;
    if (!isInSheet) setText(button.querySelector("span") ?? button, resetText());
  }
}

/** The chosen filters, each removed with one tap. Price is left out: its chips are always in view right above. */
function drawChosen(names: ReturnType<typeof filterNames>) {
  const chips = chosenFilters(state.filter)
    .filter((key) => key !== "price")
    .flatMap((key) =>
      state.filter[key].map((value) => {
        const name = escapeHtml(names[key][value]);
        return `<button type="button" data-f="${key}" data-v="${escapeHtml(value)}" aria-label="Прибрати фільтр: ${name}">${name}${icon("x")}</button>`;
      })
    );
  $("fapplied").innerHTML = chips.join("");
  $("fapplied").hidden = !chips.length;
}

/** The price chips, the chosen filters, the number on «Фільтри» and the resets. */
export function drawFilterBar({ isSheetClosed }: { isSheetClosed: boolean }) {
  const names = filterNames();
  const chosen = chosenFilters(state.filter);
  const inSheet = chosen.filter((key) => key !== "price").length;
  // counting the models for each chip is slow, so while the sheet is closed the price chips have no numbers
  if (isSheetClosed) drawChips("price", names.price);
  drawChosen(names);
  drawResets(chosen.length > 0, Boolean(state.filter.q));
  $("fbtnN").textContent = String(inSheet || "");
  $("fbtn").classList.toggle("on", inSheet > 0);
  // while searching, a phone hides what stands between the search box and the results (docs/ux.md, "Phone")
  document.body.classList.toggle("searching", Boolean(state.filter.q));
  document.body.classList.toggle("filtered", chosen.length > 0);
}

// ---- presses ----

function toggleValue({ dataset }: HTMLElement) {
  const { f: key, v: value } = dataset as { f: FilterKey; v: string };
  const chosen = state.filter[key];
  if (value === "all") state.filter[key] = [];
  else state.filter[key] = chosen.includes(value) ? chosen.filter((other) => other !== value) : [...chosen, value];
  render();
}

function resetFilters(button: HTMLElement) {
  Object.assign(state.filter, NO_FILTERS);
  if (!button.closest(".fdone")) setSearch("");
  showFirstPage();
  render();
}

/** A filter by a tag that no car has any more would hide the whole catalog. */
export function forgetLostTags() {
  const known = Object.keys(filterNames().tags);
  state.filter.tags = state.filter.tags.filter((tag) => known.includes(tag));
}

export function initFilters() {
  onPress("button[data-f]", toggleValue);
  onPress("[data-more-brands]", () => {
    areAllBrandsShown = !areAllBrandsShown;
    drawFilters();
  });
  onPress("[data-freset]", resetFilters);
}
