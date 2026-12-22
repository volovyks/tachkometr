// scripts/fuel_prices.py: the daily fuel prices and exchange rates put over site/defaults.json, and how a rate is chosen.
"use strict";
const {describe, it} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {execFileSync} = require("node:child_process");

const ROOT = path.join(__dirname, "..");
const base = JSON.parse(fs.readFileSync(path.join(ROOT, "site/defaults.json"), "utf8"));
const later = "2099-01-15"; // newer than whatever defaults.json has

function apply(day){
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fuel-"));
  const f = path.join(dir, "day.json"), d = path.join(dir, "defaults.json");
  fs.writeFileSync(f, JSON.stringify(day));
  fs.writeFileSync(d, JSON.stringify(base));
  try {
    execFileSync("python3", [path.join(ROOT, "scripts/fuel_prices.py"), "apply", f, "--defaults", d]);
    return JSON.parse(fs.readFileSync(d, "utf8"));
  } finally { fs.rmSync(dir, {recursive: true}); }
}
// combine_rates(readings, prev, prev_date, today) -> [rates, date, source]
function combine(readings){
  const code = "import json, sys; sys.path.insert(0, sys.argv[1]); import fuel_prices as f;" +
    "r = {k: (v[0], v[1]) for k, v in json.loads(sys.argv[2]).items()};" +
    "print(json.dumps(f.combine_rates(r, {'USD': 45.0, 'EUR': 48.0}, '2026-12-20', '2026-12-22')[:3]))";
  return JSON.parse(execFileSync("python3", ["-B", "-c", code, path.join(ROOT, "scripts"), JSON.stringify(readings)], {encoding: "utf8"}));
}
const fuel = {fuelPrice: 80.5, dieselPrice: 93, lpgPrice: 59};
const rates = {rates: {USD: 46.1234, EUR: 50.5}, ratesDate: later};
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.005, `${a} is not ${b}`);

describe("daily fuel prices and rates over defaults.json", () => {
  it("a new rate converts every hryvnia price, electricity too, and is named in the notes", () => {
    const d = apply({date: later, prices: fuel, ...rates});
    assert.equal(d.currency.rates.UAH, 46.1234);
    near(d.currency.rates.UAH / d.currency.rates.EUR, 50.5);
    assert.equal(d.currency.date, later);
    assert.match(d.currency.note, /15 січня 2099/);
    for (const k of Object.keys(d.pricesUah)) near(d.settings[k] * 46.1234, d.pricesUah[k]);
    assert.equal(d.pricesUah.fuelPrice, 80.5);
    assert.equal(d.pricesUah.elecPrice, base.pricesUah.elecPrice);
    assert.match(d.pricesNote, /А-95 близько 80,5 грн/);
    assert.match(d.pricesNote, /за курсом близько 46,1 грн/);
    assert.equal(d.updated, base.updated);
    assert.deepEqual(d.law, base.law);
  });
  it("a file without rates (made before 22 Dec 2026) changes only fuel", () => {
    const d = apply({date: later, prices: fuel});
    assert.deepEqual(d.currency, base.currency);
    near(d.settings.fuelPrice * base.currency.rates.UAH, 80.5);
  });
  it("newer rates apply even when the fuel prices are older than in defaults.json", () => {
    const d = apply({date: "2020-01-01", prices: fuel, ...rates});
    assert.deepEqual(d.pricesUah, base.pricesUah);
    assert.equal(d.currency.rates.UAH, 46.1234);
  });
  it("older or absurd rates are ignored", () => {
    assert.deepEqual(apply({date: later, prices: fuel, rates: rates.rates, ratesDate: "2020-01-01"}).currency, base.currency);
    assert.deepEqual(apply({date: later, prices: fuel, rates: {USD: 4.6, EUR: 50}, ratesDate: later}).currency, base.currency);
  });
});

describe("which exchange rate is taken", () => {
  const day = "2026-12-22";
  it("the first source with a sane rate", () =>
    assert.deepEqual(combine({nbu: [{USD: 45.3, EUR: 48.6}, day], privat: [{USD: 45.31, EUR: 48.6}, day]}), [{USD: 45.3, EUR: 48.6}, day, "nbu"]));
  it("the spare one when the first lacks a currency", () =>
    assert.equal(combine({nbu: [{USD: 45.3}, day], privat: [{USD: 45.3, EUR: 48.6}, day]})[2], "privat"));
  it("a big move needs both sources", () => {
    const up = {USD: 52, EUR: 55};
    assert.deepEqual(combine({nbu: [up, day]}), [{USD: 45, EUR: 48}, "2026-12-20", null]);
    assert.deepEqual(combine({nbu: [up, day], privat: [up, day]}), [up, day, "nbu"]);
  });
  it("the last known one when there is no source", () => assert.deepEqual(combine({}), [{USD: 45, EUR: 48}, "2026-12-20", null]));
});
