// How the values of the filters are written on the chips.
import { THOUSAND } from "../../logic/numbers.ts";
import { BRAND_COUNTRY } from "../../data/brands.ts";
import { BODIES, FUELS, SIZES } from "../../data/labels.ts";
import { ACCELERATION_EDGES, type FilterKey, PRICE_EDGES, YEAR_EDGES } from "../../logic/filters.ts";
import { allTags, state } from "../../store.ts";
import { NBSP, plainNumber, withCurrency } from "../text.ts";

const MILLION = 1e6;

const amount = (number: number) =>
  number < MILLION
    ? { text: plainNumber(number / THOUSAND), unit: "тис." }
    : { text: plainNumber(number / MILLION), unit: "млн" };

/** «$10–15 тис.», «700 тис.–1 млн грн» */
function sumRange(from: number, to: number) {
  const [low, high] = [amount(from), amount(to)];
  const start = low.unit === high.unit ? low.text : `${low.text} ${low.unit}`;
  return `${start}–${high.text} ${high.unit}`;
}

function sumText(number: number) {
  const { text, unit } = amount(number);
  return `${text} ${unit}`;
}

interface BandTexts {
  below: (edge: number) => string;
  between: (from: number, to: number) => string;
  above: (edge: number) => string;
}

/** The names of the bands between the edges, by the number of the band. */
const bandNames = (edges: number[], { below, between, above }: BandTexts): Record<string, string> => ({
  0: below(edges[0]),
  ...Object.fromEntries(edges.slice(1).map((edge, i) => [i + 1, between(edges[i], edge)])),
  [edges.length]: above(edges.at(-1)!)
});

function priceNames() {
  const inCurrency = (text: string) => withCurrency(text, state.currency).replace(NBSP, " ");
  return bandNames(PRICE_EDGES[state.currency], {
    below: (edge) => `до ${inCurrency(sumText(edge))}`,
    between: (from, to) => inCurrency(sumRange(from, to)),
    above: (edge) => `від ${inCurrency(sumText(edge))}`
  });
}

const YEAR_NAMES = bandNames(YEAR_EDGES, {
  below: (edge) => `до ${edge}`,
  between: (from, to) => `${from}–${to - 1}`,
  above: (edge) => `від ${edge}`
});

const ACCELERATION_NAMES = bandNames(ACCELERATION_EDGES, {
  below: (edge) => `до ${edge} с`,
  between: (from, to) => `${from}–${to} с`,
  above: (edge) => `${edge} с+`
});

const BRANDS = Object.fromEntries(
  Object.keys(BRAND_COUNTRY)
    .sort((a, b) => a.localeCompare(b))
    .map((brand) => [brand, brand])
);

/** The names by value, in the order of the chips. */
export const filterNames = (): Record<FilterKey, Record<string, string>> => ({
  year: YEAR_NAMES,
  fuel: FUELS,
  body: BODIES,
  size: SIZES,
  brand: BRANDS,
  price: priceNames(),
  acc: ACCELERATION_NAMES,
  tags: Object.fromEntries(allTags().map((tag) => [tag.toLowerCase(), tag]))
});
