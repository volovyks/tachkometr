# Calculation tests

```
make test     # or: npm ci once, then npm run test:calc
```

Node 22.18 or newer. The tests import the TypeScript modules of the site directly; those of the static pages need the built site (`_site/`). The browser is tested separately: [ui/README.md](ui/README.md).

## What is where

| File | What it checks | Data | When it fails |
|---|---|---|---|
| `formulas.test.ts` | Each formula on its own, on a made-up car with simple numbers. The expectations are worked out by hand and written in the test. | Frozen: `fixtures/defaults-2026-12-16.json` | A formula changed |
| `reference.test.ts` | 20 real cars of every kind × 4 drivers: 14 parts of the cost against `fixtures/reference-expected.json`, to within $0.50. | Frozen: `fixtures/reference-cars.csv` and the same settings | A formula changed, even slightly |
| `catalog.test.ts` | Every car of the catalog with 18 sets of settings: no NaN and no negative sums, the parts add up; every setting moves the cost the right way; the input data is sensible, every brand has a country; one well-known car costs what it did, ±1%. | Live | An error in the car data or in a formula |
| `search.test.ts` | Names in Cyrillic, word forms and accents find what the catalog calls it. | Live | `logic/search.ts` or `logic/search-words.ts` changed |
| `cars.test.ts` | `cars.csv` and `cars.min.json` give the same cars; a broken file is an error. | Live | `data/cars.ts` or `build_site_data.py` changed |
| `defaults.test.ts` | `site/defaults.json`: dates, amounts set by law, dollar prices against hryvnia ones. | Live | Something is out of date ([docs/updating-data.md](../docs/updating-data.md)) |
| `layers.test.ts` | The calculation and the data import nothing from the interface and do not touch the page. | Code | An import goes the wrong way |
| `model-pages.test.ts`, `rating.test.ts` | The static pages build, their addresses do not change, the sums are the same as in the site's messages. | Live | `scripts/build_*.ts` or `src/js/data/links.ts` changed |
| `mark-env.test.ts` | The test copy of the site (`scripts/mark_env.py`) does not send visits to the real statistics. | Live | The counter or `mark_env.py` changed |
| `fuel-prices.test.ts` | `scripts/fuel_prices.py`: daily prices over `defaults.json`, the choice of an exchange rate. | Live | The script changed |
| `styles.test.ts` | Every font size is at least 12 px; no rule mixes `::-webkit-` and `::-moz-`. | CSS | A style that is too small or that browsers would drop |

`lib/` is shared code: `frozen.ts` (data that never changes), `reference.ts` (the drivers and what is compared), `build.ts` (builds pages into a temporary folder).

## You changed a formula on purpose

1. Fix the expectations in `formulas.test.ts`: the failed test shows which number moved.
2. `node tests/update-reference.ts`, then `git diff tests/fixtures/reference-expected.json`: your change must explain every number. Commit them together.
3. If the car in "a well-known car on live data" (`catalog.test.ts`) moved, update its number.
4. Update the «Як ми рахуємо» text on the site.

The frozen files in `fixtures/` are not updated together with prices: they exist so that the references change only when a formula does.

## Adding a test

- A new rule in `logic/cost.ts` → a test in `formulas.test.ts`: `calc({car fields}, {settings})` returns everything `ownershipCost()` counts.
- A new kind of car for the references → add its row from `site/cars.csv` to `fixtures/reference-cars.csv` and run `node tests/update-reference.ts`.
