// Words and numbers as the site writes them, in Ukrainian. No page and no state here: the page builders in scripts/ use it too.

export const NBSP = "\u00a0";
export const DASH = "—";
export const MINUS = "−";

const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (char) => ENTITIES[char]);

export const roundTo = (value, step) => Math.round(value / step) * step;

export const shorten = (text, length) => (text.length > length ? `${text.slice(0, length - 1)}…` : text);

// ---- numbers: «12 345,6» ----

/** Always with this many digits after the comma. */
export function formatNumber(value, decimals = 0) {
  const digits = Math.abs(value).toFixed(decimals);
  const [whole, rest] = digits.split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+$)/g, NBSP);
  const isNegative = value < 0 && Number(digits) !== 0;
  return (isNegative ? MINUS : "") + grouped + (rest ? `,${rest}` : "");
}

const TWO_DECIMALS = 0.01;

/** With as many digits after the comma as it needs, but no more than two: «3», «2,5». */
export const plainNumber = (value) => String(Number(roundTo(value, TWO_DECIMALS).toFixed(2))).replace(".", ",");

const CURRENCY_SIGNS = { USD: "$", EUR: "€", UAH: "грн" };
export const currencySign = (currency) => CURRENCY_SIGNS[currency];

/** Puts the sign to a number that is already in the currency: «$4 297», «180 000 грн». */
export function withCurrency(number, currency) {
  if (currency === "UAH") return `${number}${NBSP}${CURRENCY_SIGNS.UAH}`;
  const sign = CURRENCY_SIGNS[currency];
  return number.startsWith(MINUS) ? number.replace(MINUS, MINUS + sign) : sign + number;
}

// ---- words after numbers ----

/** The form of a word that goes after the number. forms: [«1 рік», «2 роки», «5 років»] without the numbers. */
export function plural(number, [one, few, many]) {
  const lastDigit = number % 10;
  const isTeen = Math.floor((number % 100) / 10) === 1;
  if (isTeen || lastDigit === 0 || lastDigit > 4) return many;
  return lastDigit === 1 ? one : few;
}

/** «5 версій» */
export const counted = (number, forms) => `${formatNumber(number)} ${plural(number, forms)}`;

/** «15 тис. км», «800 км» */
export const distanceText = (km) =>
  km >= 1000 ? `${plainNumber(km / 1000)}${NBSP}тис.${NBSP}км` : `${plainNumber(km)}${NBSP}км`;

/** «3 роки», «2,5 року» */
export function yearsText(years) {
  const rounded = Number(years.toFixed(1));
  return `${plainNumber(rounded)} ${Number.isInteger(rounded) ? plural(rounded, ["рік", "роки", "років"]) : "року"}`;
}

export const range = (from, to) => (from === to ? String(from) : `${from}–${to}`);

/** The model years of the cars: «2014–2020». */
export function yearSpan(cars) {
  const years = cars.map(({ year }) => year);
  return range(Math.min(...years), Math.max(...years));
}

// ---- dates ----

const dateText = (isoDate, options) =>
  new Intl.DateTimeFormat("uk-UA", { timeZone: "UTC", ...options }).format(new Date(isoDate)).replace(/\s*р\.$/, "");

/** «16 грудня 2026» */
export const dayText = (isoDate) => dateText(isoDate, { day: "numeric", month: "long", year: "numeric" });
/** «грудень 2026» */
export const monthText = (isoDate) => dateText(isoDate, { month: "long", year: "numeric" });
