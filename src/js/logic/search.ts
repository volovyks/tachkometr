// Search in the catalog. Every word must be found somewhere in the car's text; numbers with a unit are limits:
// «до 6 с», «6–8 с», «від 300 к.с.», «до $20 тис.», «2015–2018», «4x4». A limit reads like the filter it stands for.
import type { Car, Currency, Rates } from "../types.ts";
import { THOUSAND } from "./numbers.ts";
import { ALIASES, LINKING_WORDS, STEMS, TRANSLITERATION } from "./search-words.ts";

const NUMBER = "(\\d+(?:[.,]\\d+)?)";
const START = "(?:^|\\s)";
const END = "(?=\\s|$)";
const DASH = "\\s*[-–—]\\s*";
const LESS = "(?:до|<|менше|менш|швидше(?:\\s+(?:ніж|за))?|under)\\s*";
const MORE = "(?:від|>|більше|понад|повільніше(?:\\s+(?:ніж|за))?|over)\\s*";
const UNITS = {
  acceleration: `\\s*(?:с|сек\\S*|s|sec)\\.?${END}`,
  hp: `\\s*(?:к\\.?\\s?с|л\\.?\\s?с|hp|кс|лс)\\.?${END}`
};
const CURRENCY = "(\\$|usd|дол\\S*|€|eur|євро|евро|грн|uah|гривень)";
const THOUSANDS = "(к|k|тис\\S*|тыс\\S*)";
const PRICE = `(\\$|€)?\\s*(\\d[\\d\\s]*(?:[.,]\\d+)?)\\s*${THOUSANDS}?\\.?\\s*${CURRENCY}?${END}`;

const SHORT_WORD = 2; // letters

const YEARS = /\b((?:19|20)\d\d)\s*[-–—]\s*((?:19|20)\d\d)\b/;
const YEAR = /^(19|20)\d\d$/;
const ZERO_TO_HUNDRED = /(?:^|\s)0\s*[-–—]\s*100(?:\s*км\/?год)?(?=\s|$)/g; // names the measure, not a range of seconds
const ALL_WHEEL_DRIVE =
  /(?:^|\s)(?:4x4|4х4|awd|4wd|повнопривідн\S*|повн\S*\s+прив[іо]д\S*|quattro|xdrive|4matic|4motion)(?=\s|$)/g;

interface Range {
  min: number;
  max: number;
}
interface Limits {
  year?: Range;
  acceleration?: Range;
  hp?: Range;
  price?: Range;
  allWheelDrive?: boolean;
}
interface Word {
  isYear: boolean;
  spellings: string[];
}
interface Query {
  limits: Limits;
  words: Word[];
}
interface SearchMoney {
  currency: Currency;
  rates: Rates;
}
/** What is typed, and where each car is looked through. */
export interface Search {
  query: Query;
  textOf: (car: Car) => string;
}

const pattern = (...parts: string[]) => new RegExp(START + parts.join(""), "g");
const between = (a: number, b: number): Range => ({ min: Math.min(a, b), max: Math.max(a, b) });
const toNumber = (text: string) => parseFloat(text.replace(/\s/g, "").replace(",", "."));

/** Lower case, without accents, quotes and brackets. The accents of «й», «ї» and «ё» go too: they become «и», «і» and «е». */
export function normalize(text: string) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f’'`"«»()]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const withoutGaps = (text: string) => text.replace(/[\s\-.]/g, "");

/** The text of a car that the words are looked for in. Names are also written together: «cx5» finds «CX-5». */
export function searchText(description: string) {
  const text = normalize(description);
  return ` ${text} ${withoutGaps(text)}`;
}

function currencyCode(text: string | undefined, fallback: Currency): Currency {
  if (!text) return fallback;
  if (/^(€|eur|євро|евро)/.test(text)) return "EUR";
  return /^(грн|uah|гривень)/.test(text) ? "UAH" : "USD";
}

/** Takes the limits out of the text. Returns them and the text that is left. */
function takeLimits(text: string, { currency, rates }: SearchMoney) {
  const limits: Limits = {};
  const take = (regex: RegExp, read: (...groups: string[]) => boolean | void) => {
    // read() may answer false: «до 2020» has no currency, so it is not a price and stays in the text
    text = text.replace(regex, (match, ...groups) => (read(...groups) === false ? match : " "));
  };
  const setLimit = (key: "acceleration" | "hp" | "price", change: Partial<Range>) => {
    limits[key] = { min: 0, max: Infinity, ...limits[key], ...change };
  };

  take(YEARS, (from, to) => {
    limits.year = between(Number(from), Number(to));
  });
  take(ZERO_TO_HUNDRED, () => {});
  for (const [key, unit] of Object.entries(UNITS) as [keyof typeof UNITS, string][]) {
    take(pattern(NUMBER, DASH, NUMBER, unit), (a, b) => {
      limits[key] = between(toNumber(a), toNumber(b));
    });
    take(pattern(LESS, NUMBER, unit), (number) => setLimit(key, { max: toNumber(number) }));
    take(pattern(MORE, NUMBER, unit), (number) => setLimit(key, { min: toNumber(number) }));
  }
  const takePrice = (direction: string, side: keyof Range) =>
    take(pattern(direction, PRICE), (signBefore, number, thousands, signAfter) => {
      const sign = signAfter ?? signBefore;
      if (!thousands && !sign) return false;
      const price = toNumber(number) * (thousands ? THOUSAND : 1);
      return setLimit("price", { [side]: price / rates[currencyCode(sign, currency)] });
    });
  takePrice(LESS, "max");
  takePrice(MORE, "min");
  take(ALL_WHEEL_DRIVE, () => {
    limits.allWheelDrive = true;
  });
  return { limits, text };
}

/** normalize() writes «й» as «и», in what is typed too, so the names are looked up as it writes them. */
const LATIN_NAMES = new Map(Object.entries(ALIASES).map(([name, latin]) => [normalize(name), latin]));

/** What else a word may be written as in the catalog. */
function spellings(word: string) {
  const latin = word.replace(/[а-яієґ]/g, (letter) => TRANSLITERATION[letter] ?? letter);
  const stems = STEMS.filter(([stem]) => word.startsWith(stem)).map(([, name]) => name);
  return [...new Set([word, LATIN_NAMES.get(word) ?? word, ...stems, latin])];
}

/** money: { currency, rates } for prices in the search; a price without a sign is in the currency on the screen. */
export function parseSearch(query: string, money: SearchMoney): Query {
  const { limits, text } = takeLimits(normalize(query), money);
  let words = text.split(" ").filter(Boolean);
  if (words.length > 1 || Object.keys(limits).length) words = words.filter((word) => !LINKING_WORDS.includes(word));
  return {
    limits,
    words: words.map((word) => ({ isYear: YEAR.test(word), spellings: spellings(word) }))
  };
}

function fitsLimits(car: Car, { year, acceleration, hp, price, allWheelDrive }: Limits) {
  const within = (range: Range | undefined, value: number) =>
    !range || (value > 0 && value >= range.min && value <= range.max);
  // seconds count like the «0–100» filter: «до 6 с» is under 6, and 6.0 is in «6–8 с»
  const isUnderLimit = !acceleration || car.acceleration < acceleration.max;
  return (
    within(year, car.year) &&
    within(acceleration, car.acceleration) &&
    isUnderLimit &&
    within(hp, car.hp) &&
    within(price, car.price) &&
    (!allWheelDrive || car.drive === "AWD")
  );
}

/** Short words and numbers must begin a word: «bmw 3» must not find i3 and 530d. */
const isFound = (word: string, text: string) =>
  text.includes(word.length <= SHORT_WORD || /^\d+$/.test(word) ? ` ${word}` : word);

const isWordFound = ({ isYear, spellings: variants }: Word, text: string) =>
  isYear ? text.includes(variants[0]) : variants.some((variant) => isFound(variant, text)); // the year is in the text too

/** search: { query: parseSearch(), textOf: car → searchText() }, or null when nothing is typed. */
export function fitsSearch(car: Car, search: Search | null) {
  if (!search) return true;
  const { limits, words } = search.query;
  if (!fitsLimits(car, limits)) return false;
  if (!words.length) return true;
  const text = search.textOf(car) + (car.tags.length ? ` ${normalize(car.tags.join(" "))}` : "");
  return words.every((word) => isWordFound(word, text));
}

/** Is every word in the model's own name: «bmw 3» puts 3 Series above i3. */
export function isNamed({ brand, model }: Pick<Car, "brand" | "model">, { words }: Query) {
  const name = ` ${normalize(`${brand} ${model}`)}`;
  const together = withoutGaps(name);
  return words
    .filter(({ isYear }) => !isYear)
    .every(({ spellings: variants }) =>
      variants.some(
        (variant) => name.includes(` ${variant}`) || (variant.length > SHORT_WORD && together.includes(variant))
      )
    );
}
