// Reads defaults.json: the usual settings, tariffs, exchange rates and amounts set by law.
// What each field means and how to update it: docs/updating-data.md.
import type { Defaults, DefaultsFile } from "../types.ts";

/** Amounts set by law change on 1 January: the row of this year, or the latest one before it. */
function lawOfYear(byYear: DefaultsFile["law"]["byYear"], year: number) {
  const years = Object.keys(byYear).filter((key) => Number(key) <= year);
  return byYear[Math.max(...years.map(Number))];
}

/** Everything is in dollars, except osagoUah and pensionUah, which are compared with sums in hryvnias. */
export function readDefaults(json: DefaultsFile, today = new Date()): Defaults {
  const { law, currency } = json;
  const uahRate = currency.rates.UAH;
  const pricesYear = Number(json.updated.slice(0, 4));
  const { livingWageUah } = lawOfYear(law.byYear, today.getFullYear());
  return {
    // what a visitor can change, by the names saved in browsers and shared links; a plug-in hybrid's electric share is worked out for each car until it is set
    settings: { ...json.settings, phevEl: -1 },
    // what is the same for everyone
    tariffs: {
      ...json.tariffs,
      luxTax: Math.round(law.luxTaxUah / uahRate),
      pensionUah: law.pensionLivingWages.map((wages) => wages * livingWageUah),
      uahRate,
      year: pricesYear // the age of a car is counted from the year of the prices
    },
    luxuryTax: { uah: law.luxTaxUah, listYear: law.luxListYear },
    currency: currency.default,
    rates: currency.rates, // units of a currency in one dollar
    ratesNote: currency.note,
    pricesDate: json.pricesDate,
    pricesNote: json.pricesNote,
    feedbackUrl: json.feedbackUrl,
    ratingYear: pricesYear + 1, // the prices of December 2026 make the rating of 2027
    popularity: json.popularity // listings on AUTO.RIA by «brand|model»
  };
}
