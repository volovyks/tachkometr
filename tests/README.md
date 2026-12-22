# Calculation tests

```
node --test "tests/*.test.js"
```

Needs only Node 22+, no `npm install`. The tests take the page script from `site/js/main.js` and run `calc()` without a browser (`tests/lib/model.js`), so they check exactly the code that runs on the site. GitHub runs them on every push and PR (`.github/workflows/check.yml`).

## What is where

| File | What it checks | Data | When it fails |
|---|---|---|---|
| `formulas.test.js` | Each formula on its own, on a made-up car with simple numbers: fuel (city/highway, diesel +12%), EV (+18%, home/stations, night tariff), plug-in hybrid, LPG kit (installed / will install, TSI costs more), compulsory insurance by engine size, comprehensive insurance, servicing, tyres, repairs and their cap, depreciation (slowing down, 5% minimum, mileage, new −16%), income from the money, one-off costs, pension levy by thresholds, luxury tax, the chart and money by period, amounts from laws on 1 January. The expectations are worked out by hand and written in the test. | Frozen: `fixtures/defaults-2026-12-16.json`, "today" = 16.12.2026 | A formula changed |
| `reference.test.js` | 20 real cars (petrol, diesel, LPG, hybrid, PHEV, EV; new from the showroom and from 1990; with the luxury tax; estimated by class) × 4 driver profiles (default; taxi; careful for 10 years; half a year without mileage). Compares 14 parts of the calculation with `fixtures/reference-expected.json` to within $0.50. | Frozen: `fixtures/reference-cars.csv` + the same defaults snapshot | A formula changed, even slightly |
| `catalog.test.js` | The whole `site/cars.csv` with 16 sets of settings: no NaN and no negative amounts, the parts add up to the total, money and the chart agree; every setting moves the total the right way for every car (mileage, fuel prices, home/stations, city/highway, LPG kit, comprehensive insurance, independent/dealer service); the input data is sensible; Qashqai 2023 ≈ $6,265 ±1%. | Live `site/cars.csv` and `site/defaults.json` | An error in the car data or in a formula; a price update moved the Qashqai by more than 1% |
| `rating.test.js` | The ranking page (`scripts/build_rating.js`) builds, has all sections, no NaN; rows link to model pages and rating/ is added to sitemap.xml when those exist. | Live `site/cars.csv` and `site/defaults.json` | The ranking script broke, or `calc()` changed so that it no longer works |
| `mark-env.test.js` | The test copy of the site (`scripts/mark_env.py`): the home page, model pages and the ranking do not send visits to the real GoatCounter stats: they either do not count at all or count only in a separate counter | builds the pages in a temporary folder | The counter on the pages or `mark_env.py` changed |
| `defaults.test.js` | `site/defaults.json`: the `updated` date, the `law.byYear` row for the current year, pension levy thresholds, the luxury tax and fuel prices in dollars = hryvnia amounts at the rate. | Live `site/defaults.json` | Something is out of date or was not updated together (see [docs/updating-data.md](../docs/updating-data.md)) |
| `model-pages.test.js`, `model-pages-share.test.js` | Model page addresses (`modelSlug()` in `site/js/main.js`): two models never share one, and an address does not change when a version is added; the "Share" script on the model pages is valid and the button is on every page. | Live `site/cars.csv` | `modelSlug()` or `scripts/build_model_pages.js` changed |
| `app-structure.test.js`, `typography.test.js` | No top-level function or variable in `site/js/main.js` is declared twice (the later one would silently replace the earlier); every font size in `site/styles.css` is at least the minimum. | `site/js/main.js`, `site/styles.css` | A duplicate name, or a font size that is too small |

## You changed a formula on purpose

1. Fix the expectations in `formulas.test.js` (where the test failed, you can see which number changed).
2. Recompute the references: `node tests/update-reference.js`, then `git diff tests/fixtures/reference-expected.json`: every change must be explained by your edit. Commit them together.
3. If the Qashqai in `catalog.test.js` moved, update the number in `REF`.
4. Update the "How we calculate" text on the site.

The frozen files in `fixtures/` are not updated together with prices: their purpose is to calculate from the same inputs, so the references change only when the formulas change.

## Adding a test

- A new rule in `calc()` → a test in `formulas.test.js`: `calc({car fields}, {settings})` returns everything the site calculates (`energy`, `maint`, `tires`, `rep`, `ins`, `kasko`, `tax`, `levy`, `depYr`, `opp`, `extra`, `total`…). The made-up car's fields are in `m.car()` in `lib/model.js`.
- A new kind of car for the references → add a row from `site/cars.csv` to `fixtures/reference-cars.csv` and run `node tests/update-reference.js`.
