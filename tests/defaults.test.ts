// defaults.json: dates, amounts set by law and prices that everything on the site is computed from.
// These are the 1 January reminders: they fail or warn when something is out of date (docs/updating-data.md).
import type { DefaultsFile, Settings } from "../src/js/types.ts";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readJson } from "../scripts/lib/site.ts";
import { readDefaults } from "../src/js/data/defaults.ts";

const json: DefaultsFile & { pricesUah: Partial<Settings> } = readJson("site/defaults.json");
const { law, pricesUah, settings: usualSettings } = json;
const { settings, tariffs, rates } = readDefaults(json);

const today = new Date();
const thisYear = today.getFullYear();
const DAY = 24 * 60 * 60 * 1000;
const STALE_DAYS = 45;
const PRICE_TOLERANCE = 0.02;

describe("defaults.json", () => {
  it("updated is a YYYY-MM-DD date and not in the future", () => {
    assert.match(json.updated, /^\d{4}-\d{2}-\d{2}$/);
    const updated = new Date(json.updated);
    assert.ok(updated <= today, "updated is in the future");
    const age = Math.floor((today.getTime() - updated.getTime()) / DAY);
    if (age > STALE_DAYS) console.warn(`! Fuel prices and exchange rates are ${age} days old: scripts/set_prices.py`);
  });
  it("the reference year for car age is the year of updated", () =>
    assert.equal(tariffs.year, Number(json.updated.slice(0, 4))));
  it(`law.byYear has a row for ${thisYear} (subsistence minimum, minimum wage)`, () => {
    assert.ok(law.byYear[thisYear], `add law.byYear["${thisYear}"] to site/defaults.json`);
    if (law.luxListYear < thisYear)
      console.warn(
        `! The luxury tax list is for ${law.luxListYear}; the Ministry of Economy publishes a new one by 1 February`
      );
  });
  it("pension levy thresholds come from the current year's subsistence minimum", () => {
    const { livingWageUah } = law.byYear[thisYear];
    assert.deepEqual(tariffs.pensionUah, [165 * livingWageUah, 290 * livingWageUah]);
  });
  it("fuel and electricity prices in dollars are the hryvnia prices at the rate (±2%)", () => {
    const wrong = Object.entries(pricesUah).filter(
      ([key, uah]) =>
        Math.abs(usualSettings[key as keyof typeof usualSettings] * rates.UAH - uah) > uah * PRICE_TOLERANCE
    );
    assert.deepEqual(wrong, []);
  });
  it("every setting is a finite number", () => {
    const wrong = Object.entries(settings).filter(([, value]) => !Number.isFinite(value));
    assert.deepEqual(wrong, []);
  });
});
