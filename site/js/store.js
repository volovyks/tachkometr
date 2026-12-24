// The state of the site: the catalog, the visitor's settings, filters and comparison. It joins the data and the
// calculation, knows nothing about the page, and is used by ui/ and by the page builders in scripts/.
import { BRAND_COUNTRY, COUNTRIES } from "./data/brands.js";
import { BODIES, classLabel, FUELS, SIZES } from "./data/labels.js";
import { readStoredJson, STORED, writeStoredJson } from "./data/storage.js";
import { costTerms, ownershipCost } from "./logic/cost.js";
import { BAND_COUNT, carFilter, FILTER_KEYS, NO_FILTERS } from "./logic/filters.js";
import { groupByModel, modelKey } from "./logic/versions.js";
import { parseSearch, searchText } from "./logic/search.js";
import { sortedNumbers } from "./logic/numbers.js";

export const KM_MAX = 250000; // a year, about 685 a day
const SORTS = ["pop", "total", "value", "acc", "year", "name"];
/** Settings that are sums: kept in dollars, shown and typed in the chosen currency. */
export const MONEY_SETTINGS = ["fuelPrice", "dieselPrice", "lpgPrice", "elecPrice", "pubPrice", "parkMonth"];

const NO_CHOICE = { ...NO_FILTERS, q: "", bsort: "pop" };

export const state = {
  cars: [],
  settings: {}, // see defaults.json → settings
  filter: { ...NO_CHOICE }, // FILTER_KEYS, q: the search, bsort: the order of the catalog
  currency: "",
  period: "month", // sums per "month" or "year"
  carId: null // the car whose card was opened last
};

export let defaults = null; // data/defaults.js
let carsById = new Map();
let models = new Map();
let costs = new Map();
let sortedTotals = [];

/** Fills the state with the catalog and the usual settings. */
export function initStore(data) {
  defaults = data.defaults;
  state.cars = data.cars;
  carsById = new Map(state.cars.map((car) => [car.id, car]));
  models = groupByModel(state.cars);
  resetState();
}

/** Back to what a new visitor sees. */
export function resetState() {
  for (const car of state.cars) Object.assign(car, { starred: false, tags: [] });
  Object.assign(state, {
    filter: { ...NO_CHOICE },
    currency: defaults.currency,
    period: "month",
    carId: state.cars[0].id
  });
  changeSettings(defaults.settings);
}

// ---- cars ----

export const carById = (id) => carsById.get(id);
export const starredCars = () => state.cars.filter((car) => car.starred);
export const modelCount = () => models.size;
export const versionsOf = (car) => models.get(modelKey(car));
export const popularityOf = (car) => defaults.popularity[modelKey(car)] ?? 0;

const TAG_LENGTH = 40;

/** Tags compare without case; the first spelling wins. */
export function uniqueTags(tags) {
  const byName = new Map();
  for (const tag of tags) {
    const text = tag.trim().replace(/\s+/g, " ").slice(0, TAG_LENGTH);
    if (text && !byName.has(text.toLowerCase())) byName.set(text.toLowerCase(), text);
  }
  return [...byName.values()];
}

export const allTags = () => uniqueTags(state.cars.flatMap((car) => car.tags));

// ---- settings and costs ----

export const terms = () => costTerms(state.settings, defaults.tariffs);

export function changeSettings(changes) {
  Object.assign(state.settings, changes);
  const current = terms();
  costs = new Map(state.cars.map((car) => [car.id, ownershipCost(car, current)]));
  sortedTotals = sortedNumbers([...costs.values()].map(({ total }) => total));
}

/** The yearly cost of a car with the visitor's settings: see ownershipCost(). */
export const costOf = (car) => costs.get(car.id);
export const allTotals = () => sortedTotals;

// ---- currency ----

/** How many units of the chosen currency are in one dollar. */
export const currencyRate = () => defaults.rates[state.currency];

// ---- filters and search ----

const searchTexts = new Map();

function searchTextOf(car) {
  if (!searchTexts.has(car.id)) {
    const { name, brand, model, generation, modification, engine, year } = car;
    const country = COUNTRIES[BRAND_COUNTRY[brand]];
    const words = [
      name,
      brand,
      model,
      generation,
      modification,
      engine,
      FUELS[car.fuel],
      classLabel(car),
      country,
      year
    ];
    searchTexts.set(car.id, searchText(words.join(" ")));
  }
  return searchTexts.get(car.id);
}

/** What is typed in the search, for fitsSearch(); null when nothing is. */
export function currentSearch() {
  if (!state.filter.q) return null;
  return {
    query: parseSearch(state.filter.q, { currency: state.currency, rates: defaults.rates }),
    textOf: searchTextOf
  };
}

export const filterMoney = () => ({ currency: state.currency, rate: currencyRate() });

/** A test for one car: is it in the list with the current filters and search. */
export const catalogFilter = () => carFilter(state.filter, filterMoney(), currentSearch());

// ---- saving in the browser ----

const FORMAT = 14;
/** Since this format the first band of 0–100 is «до 5 с»; before, it was «до 6 с», now two bands. */
const FIVE_SECONDS_FORMAT = 14;
/** The rates that saves without fxRate were made at (before 22 December 2026). */
const FIRST_RATES = { USD: 1, EUR: 0.9314, UAH: 45.33 };

/** Saves only what differs from the usual, so that new prices and settings reach everyone who has not changed them. */
export function saveState() {
  const { filter, currency, period, carId } = state;
  const changed = Object.entries(state.settings).filter(([key, value]) => value !== defaults.settings[key]);
  writeStoredJson(STORED.state, {
    fmt: FORMAT,
    shared: Object.fromEntries(changed),
    filter,
    currency,
    period,
    editing: carId,
    fxRate: currencyRate(),
    cars: state.cars
      .filter((car) => car.starred || car.tags.length)
      .map(({ id, starred, tags }) => ({ id, ...(starred && { star: true }), ...(tags.length && { tags }) }))
  });
}

function savedSettings({ shared = {}, currency, fxRate }) {
  // sums keep their value in the currency they were typed in: «80 грн» stays 80 when the rate changes
  const code = defaults.rates[currency] ? currency : defaults.currency;
  const rateChange = (fxRate ?? FIRST_RATES[code]) / defaults.rates[code];
  const settings = {};
  for (const [key, value] of Object.entries(shared)) {
    if (!(key in defaults.settings) || !Number.isFinite(value)) continue;
    if (key === "km" && !(value >= 0 && value <= KM_MAX)) continue;
    settings[key] = MONEY_SETTINGS.includes(key) ? value * rateChange : value;
  }
  return settings;
}

const splitFirstBand = (bands) => bands.flatMap((band) => (band === "0" ? ["0", "1"] : String(Number(band) + 1)));

function savedFilter(saved = {}, format = 0) {
  const lists = { ...saved };
  if (saved.acc && format < FIVE_SECONDS_FORMAT) lists.acc = splitFirstBand(saved.acc);
  const isBand = (key) => (value) => /^\d$/.test(value) && value < BAND_COUNT[key];
  const isKnown = {
    fuel: (value) => value in FUELS,
    body: (value) => value in BODIES,
    size: (value) => value in SIZES,
    brand: (value) => value in BRAND_COUNTRY,
    year: isBand("year"),
    price: isBand("price"),
    acc: isBand("acc")
  };
  const known = FILTER_KEYS.map((key) => [key, (lists[key] ?? []).filter(isKnown[key] ?? Boolean)]);
  return {
    ...Object.fromEntries(known),
    q: saved.q ?? "",
    bsort: SORTS.includes(saved.bsort) ? saved.bsort : "pop"
  };
}

export function loadState() {
  const saved = readStoredJson(STORED.state);
  if (!Array.isArray(saved?.cars)) return;
  for (const { id, star, tags } of saved.cars) {
    const car = carById(id); // a car may be gone from the catalog since
    if (car) Object.assign(car, { starred: Boolean(star), tags: uniqueTags(tags ?? []) });
  }
  state.filter = savedFilter(saved.filter, saved.fmt);
  if (defaults.rates[saved.currency]) state.currency = saved.currency;
  if (["month", "year"].includes(saved.period)) state.period = saved.period;
  if (carById(saved.editing)) state.carId = saved.editing;
  const settings = savedSettings(saved);
  if (Object.keys(settings).length) changeSettings(settings);
}
