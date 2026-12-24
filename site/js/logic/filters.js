// Filters of the catalog. A filter is a list of chosen values per key; an empty list means «Усі».
import { fitsSearch } from "./search.js";

export const FILTER_KEYS = ["year", "fuel", "body", "size", "brand", "price", "acc", "tags"];

export const NO_FILTERS = Object.fromEntries(FILTER_KEYS.map((key) => [key, []]));

/** Off-roaders are the biggest crossovers in the catalog, but people look for them as a body of their own. */
const bodyOf = ({ body, size }) => (body === "suv" && size === "offroad" ? "offroad" : body);

const SIZE_BY_BODY = { mpv: "large", pickup: "large", coupe: "compact" };
const sizeOf = ({ body, size }) => SIZE_BY_BODY[body] ?? (size === "offroad" ? "large" : size);

// ---- bands: a band goes from one edge up to the next one, not including it ----

/** Model years. */
export const YEAR_EDGES = [2010, 2015, 2020, 2023];
/** Seconds from 0 to 100 km/h. */
export const ACCELERATION_EDGES = [5, 6, 8, 10];
/** Round sums in each currency, so the bands differ a little between currencies. */
export const PRICE_EDGES = {
  USD: [10000, 15000, 20000, 30000],
  EUR: [10000, 15000, 20000, 30000],
  UAH: [500000, 700000, 1000000, 1500000]
};
export const BAND_COUNT = {
  year: YEAR_EDGES.length + 1,
  price: PRICE_EDGES.USD.length + 1,
  acc: ACCELERATION_EDGES.length + 1
};

const bandOf = (edges, value) => String(edges.filter((edge) => value >= edge).length);

/**
 * The values of a car under each filter key, as strings; an empty list when the catalog has no figure.
 * money: { currency, rate }, the currency on the screen and its rate to the dollar.
 */
export function filterValues(car, { currency, rate }) {
  return {
    year: [bandOf(YEAR_EDGES, car.year)],
    fuel: [car.fuel],
    body: [bodyOf(car)],
    size: [sizeOf(car)],
    brand: [car.brand],
    price: [
      bandOf(
        PRICE_EDGES[currency].map((edge) => edge / rate),
        car.price
      )
    ],
    acc: car.acceleration > 0 ? [bandOf(ACCELERATION_EDGES, car.acceleration)] : [],
    tags: car.tags.map((tag) => tag.toLowerCase())
  };
}

const passes = (chosen, values) => !chosen.length || values.some((value) => chosen.includes(value));

/** The filter keys that a car with these values does not pass. */
export const failedFilters = (filter, values) => FILTER_KEYS.filter((key) => !passes(filter[key], values[key]));

export const chosenFilters = (filter) => FILTER_KEYS.filter((key) => filter[key].length);

/** A test for one car: does it pass every filter and the search. search: { query, textOf }, see search.js. */
export function carFilter(filter, money, search) {
  return (car) => !failedFilters(filter, filterValues(car, money)).length && fitsSearch(car, search);
}
