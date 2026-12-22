// Sums in the chosen currency and period. Inside the site every sum is in US dollars per year.
import { THOUSAND } from "../logic/numbers.js";
import { MONTHS_IN_YEAR } from "../logic/cost.js";
import { currencyRate, state } from "../store.js";
import { currencySign, formatNumber, NBSP, roundTo, withCurrency } from "./text.js";

const isHryvnia = () => state.currency === "UAH";
export const toCurrency = (usd) => usd * currencyRate();

/** «$4 297», «180 000 грн» */
export const money = (usd, decimals) => withCurrency(formatNumber(toCurrency(usd), decimals), state.currency);

// ---- per month or per year ----

export const isMonthly = () => state.period === "month";
export const perPeriod = (usdPerYear) => (isMonthly() ? usdPerYear / MONTHS_IN_YEAR : usdPerYear);
export const periodMoney = (usdPerYear) => money(perPeriod(usdPerYear));
export const perPeriodSuffix = () => (isMonthly() ? "/міс" : "/рік");
export const perPeriodText = () => (isMonthly() ? "на місяць" : "на рік");

// ---- rounded ----

const HEADLINE_STEP_UAH = 100; // as on the model pages, where a shared link leads

function readableStep(number) {
  const size = Math.abs(number);
  if (size >= 10000) return 100;
  return size >= 1000 ? 10 : 1;
}

function roundedMoney(usdPerYear, stepOf) {
  const number = toCurrency(perPeriod(usdPerYear));
  return withCurrency(formatNumber(roundTo(number, stepOf(number))), state.currency);
}

/** For pictures and messages: three or four digits that matter. */
export const readableMoney = (usdPerYear) => roundedMoney(usdPerYear, readableStep);
/** The main sum of a message or a picture. */
export const headlineMoney = (usdPerYear) =>
  roundedMoney(usdPerYear, (number) => (isHryvnia() ? HEADLINE_STEP_UAH : readableStep(number)));

const MILLION = 1e6;

/**
 * «180 тис. грн», «$1,2 млн». gap: the distance between neighbouring labels of a chart, in the chosen currency:
 * the sums keep enough digits to stay different.
 */
export function shortMoney(usd, gap) {
  const number = toCurrency(usd);
  const size = Math.abs(number);
  if (size < THOUSAND) return withCurrency(formatNumber(number), state.currency);
  const isMillions = size >= MILLION;
  let step = isMillions ? MILLION / 10 : THOUSAND / 10;
  if (!isMillions && size >= 100 * THOUSAND) step = THOUSAND;
  while (gap && step > 1 && Math.round(gap) % step) step /= 10;
  const unit = isMillions ? MILLION : THOUSAND;
  const MOST_DECIMALS = 3;
  const short = formatNumber(roundTo(number, step) / unit, MOST_DECIMALS).replace(/,?0+$/, "");
  return withCurrency(`${short}${NBSP}${isMillions ? "млн" : "тис."}`, state.currency);
}

const WHOLE_THOUSANDS_FROM = 100;

/** Where there is room only for a few digits, «18,5»: the unit is named once for all of them. */
export function thousands(usd) {
  const number = toCurrency(usd) / THOUSAND;
  return formatNumber(number, number >= WHOLE_THOUSANDS_FROM ? 0 : 1);
}
export const thousandsUnit = () => `тис. ${currencySign(state.currency)}`;

// ---- prices ----

/** The price of a litre or a kWh. */
export const unitPrice = (usd) => money(usd, isHryvnia() ? 2 : 3);

/** «≈» marks a price that was not checked against listings. */
export const priceText = (car) => (car.priceChecked ? "" : `≈${NBSP}`) + money(car.price);
