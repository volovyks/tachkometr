// Sums on the static pages: hryvnias at the usual settings. The site shows the same sums to a new visitor (site/js/ui/money.js).
import { formatNumber, NBSP, range, roundTo, withCurrency } from "../../site/js/ui/text.js";
import { MONTHS_IN_YEAR } from "../../site/js/logic/cost.js";

const COST_STEP = 100; // hryvnias
const THOUSAND = 1e3;
const MILLION = 1e6;

const withoutSign = (sum) => sum.replace(`${NBSP}грн`, "");

/** uahRate: hryvnias in one dollar. Sums are in dollars, costs per year. */
export function hryvniaFormats(uahRate) {
  const rounded = (usd) => formatNumber(roundTo(usd * uahRate, COST_STEP));
  const perMonth = (cost) => withCurrency(rounded(cost / MONTHS_IN_YEAR), "UAH");

  function shortPrice(usd) {
    const price = usd * uahRate;
    const isMillions = roundTo(price, THOUSAND) >= MILLION;
    return isMillions
      ? { number: formatNumber(price / MILLION, 1), unit: "млн" }
      : { number: formatNumber(price / THOUSAND), unit: "тис." };
  }

  function priceRange(from, to) {
    const [low, high] = [shortPrice(from), shortPrice(to)];
    const lowText = low.unit === high.unit ? low.number : `${low.number}${NBSP}${low.unit}`;
    const numbers = low.number === high.number && low.unit === high.unit ? high.number : `${lowText}–${high.number}`;
    return withCurrency(`${numbers}${NBSP}${high.unit}`, "UAH");
  }

  return {
    perMonth,
    perMonthRange: (from, to) => withCurrency(range(withoutSign(perMonth(from)), withoutSign(perMonth(to))), "UAH"),
    perYear: (cost) => withCurrency(rounded(cost), "UAH"),
    /** «540 тис. грн», «1,2 млн грн» */
    price: (usd) => priceRange(usd, usd),
    priceRange,
    perLitre: (usd) => withCurrency(formatNumber(usd * uahRate), "UAH")
  };
}

export const dollars = (usd) => withCurrency(formatNumber(usd), "USD");
