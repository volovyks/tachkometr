// Sums on the static pages: hryvnias at the usual settings. The site shows the same sums to a new visitor (src/js/ui/money.ts).
import { formatNumber, NBSP, range, roundTo, withCurrency } from "../../src/js/ui/text.ts";
import { MONTHS_IN_YEAR } from "../../src/js/logic/cost.ts";
import { MILLION, THOUSAND } from "../../src/js/logic/numbers.ts";

const COST_STEP = 100; // hryvnias

const withoutSign = (sum: string) => sum.replace(`${NBSP}грн`, "");

/** uahRate: hryvnias in one dollar. Sums are in dollars, costs per year. */
export function hryvniaFormats(uahRate: number) {
  const rounded = (usd: number) => formatNumber(roundTo(usd * uahRate, COST_STEP));
  const perMonth = (cost: number) => withCurrency(rounded(cost / MONTHS_IN_YEAR), "UAH");

  function shortPrice(usd: number) {
    const price = usd * uahRate;
    const isMillions = roundTo(price, THOUSAND) >= MILLION;
    return isMillions
      ? { number: formatNumber(price / MILLION, 1), unit: "млн" }
      : { number: formatNumber(price / THOUSAND), unit: "тис." };
  }

  function priceRange(from: number, to: number) {
    const [low, high] = [shortPrice(from), shortPrice(to)];
    const lowText = low.unit === high.unit ? low.number : `${low.number}${NBSP}${low.unit}`;
    const numbers = low.number === high.number && low.unit === high.unit ? high.number : `${lowText}–${high.number}`;
    return withCurrency(`${numbers}${NBSP}${high.unit}`, "UAH");
  }

  return {
    perMonth,
    perMonthRange: (from: number, to: number) =>
      withCurrency(range(withoutSign(perMonth(from)), withoutSign(perMonth(to))), "UAH"),
    perYear: (cost: number) => withCurrency(rounded(cost), "UAH"),
    /** «540 тис. грн», «1,2 млн грн» */
    price: (usd: number) => priceRange(usd, usd),
    priceRange,
    perLitre: (usd: number) => withCurrency(formatNumber(usd * uahRate), "UAH")
  };
}

export const dollars = (usd: number) => withCurrency(formatNumber(usd), "USD");
