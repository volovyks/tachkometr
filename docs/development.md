# Development

How the TachkoMetr code is laid out and how to change it without breaking anything.
What the site does for visitors is in the [README](../README.md) (Ukrainian). Updating prices and laws: [updating-data.md](updating-data.md).
Colours, fonts, radii and buttons: [design-tokens.md](design-tokens.md). How the interface behaves: [ux.md](ux.md).

## In short

```
make serve    # the site on http://localhost:8000
make check    # everything GitHub checks on every PR: catalog, cars.min.json, calculation, script lint
make build    # after changes in data/catalog/: site/cars.csv, site/cars.min.json and the version marks of styles.css/app.js
```

Without `make`: the commands are in the [Makefile](../Makefile), each one a single `python3 …` or `node …` line.
The site, the data and the calculation need only Python 3 and Node 22+ (`node --test` with a file pattern; CI uses Python 3.12 and Node 22), no `pip`/`npm install`.
The linter (`ruff`) is optional, see below. Only the browser checks need `npm ci` (Playwright), `make ui`.

The site does not open from `file://`: it loads its data with `fetch`, so serve it (`make serve`, which is `python3 -m http.server 8000 --directory site`) and open http://localhost:8000.

## Repository layout

```
site/        everything the site serves, published as is (index.html, app.js, styles.css, cars.csv, defaults.json, fonts, icons …)
data/        the car catalog (source of truth) and the data schema
scripts/     build, data and deploy scripts
tests/       calculation tests (node --test) and browser tests (tests/ui/, Playwright)
docs/        developer documentation
.github/     CI workflows
```

Only `site/` reaches the public site. `data/`, `scripts/`, `tests/` and `docs/` stay in the repository.

## Environments and releases

Two copies of the site from two branches:

| Branch | Address | What is there | Deployed by |
|---|---|---|---|
| `develop` | dev.tachkometr.com.ua | everything new, experiments | `env-deploy.yml`, Cloudflare Pages |
| `main` | tachkometr.com.ua | production | `pages.yml`, GitHub Pages |

- **New work:** a branch from `develop` → PR into `develop`. The checks (`check.yml`, `ui.yml`) run on every PR.
- **Merging into `develop`:** auto-merge (Enable auto-merge / "merge when ready"). The PR merges by itself once `check-ok` and `ui-ok` are green: the ruleset on `develop` requires them. There is no need to bring the branch up to date with `develop`, only when GitHub shows a conflict. The `cars.min.json` bot (`site-data.yml`) commits only to `main`; for dev, `env-deploy.yml` rebuilds these files during the deploy.
- **Shipping a release:** check dev.tachkometr.com.ua, then a PR `develop` → `main`. After the merge `release.yml` tags it by date (`v2026.12.20`, a second one on the same day `v2026.12.20.2`), creates a GitHub Release listing the PRs and re-runs the deploy, so the version shows in the site footer.
- **Urgent production fix:** a `hotfix/…` branch from `main` → PR into `main` (it becomes a release too), then the same commit into `develop` (`git cherry-pick`), so the fix is not lost.
- Nothing is merged into `main` directly, only as above.
- Production changes only this way. The repository's default branch is `develop`, and GitHub takes `schedule` and `workflow_run` from it, so the hourly deploy lives in `pages-trigger.yml`: it only runs `pages.yml --ref main`, so production is built from the code and the `pages.yml` version on `main`. A change to `pages.yml` on `develop` reaches production only with a release.
- The model pages and the ranking are required in the build (the "Share" button and the footer link to them): if their build fails, the deploy stops and the previous version of the site stays up. The preview pictures are not: without them the site is deployed with a warning.

The test copy has a DEV label at the top of the page, is closed to search engines (`noindex`, `robots.txt`, `X-Robots-Tag`), and its visits are either not counted or go to a separate GoatCounter site (the `GOATCOUNTER_DEV` variable). `scripts/mark_env.py` does all of this during the build; nothing changes in the repository. One-time setup (Cloudflare, DNS) is described at the top of `env-deploy.yml`.

## Files

| What | Where | How it changes |
|---|---|---|
| Site markup | `site/index.html` | by hand |
| Styles | `site/styles.css` | by hand |
| All site code and the calculation | `site/app.js` | by hand |
| Car database for the site | `site/cars.csv` | **built** by `scripts/build_cars.py` from `data/catalog/` |
| Packed copy of the database that the site loads first | `site/cars.min.json` | **built** by `scripts/build_site_data.py` (or a GitHub Action on `main`) |
| Settings, fuel prices, exchange rates, laws | `site/defaults.json` | by hand or with `scripts/set_prices.py`, `scripts/popularity.py`; fuel prices and exchange rates are put over it in the site build every day (`scripts/fuel_prices.py`) |
| Car catalog (source of truth) | `data/catalog/*.csv` | by hand and with the `scripts/ria_*.py` scripts; see [its README](../data/catalog/README.md) |
| Archivo font | `site/fonts/` | by hand (licence `site/fonts/OFL.txt`) |
| Icons, social preview picture | `site/favicon*`, `site/apple-touch-icon.png`, `site/og-image.png` | by hand |
| Installable app: manifest and icons | `site/manifest.webmanifest`, `site/icons/` | by hand |
| Offline copy of the site (service worker) | `site/sw.js` | by hand; see "Installable app" below |
| Calculation tests | `tests/*.test.js`, `tests/lib/`, `tests/fixtures/` | by hand; see [tests/README.md](../tests/README.md) |
| Browser checks (Playwright) | `tests/ui/` (with its `playwright.config.js`), `package.json` | by hand; see [tests/ui/README.md](../tests/ui/README.md) |
| Data schema | `data/schema.json`, [data/SCHEMA.md](../data/SCHEMA.md) | by hand; checked by `scripts/validate_data.py` |
| CI | `.github/workflows/check.yml` (data and calculation), `ui.yml` (browser), `site-data.yml` (rebuilds `cars.min.json`), `pages.yml` (deploys production to Pages from `main`, with stats for the widget), `pages-trigger.yml` (runs `pages.yml` from `main` hourly and after the bot), `env-deploy.yml` (dev), `release.yml` (tag and release) | by hand |
| Model pages for Google and messenger previews (`auto/<model>/`, picture `og.png`, `sitemap.xml`) | not in the repository, **built** by `.github/workflows/pages.yml`: `scripts/build_model_pages.js` (amounts from `calc()` with default settings), `scripts/render_og_images.js` (Playwright), style `site/model-pages.css` | by scripts; locally: `node scripts/build_model_pages.js --out /tmp/site`. Addresses come from `modelSlug()` in `app.js`, so "Share" in the card leads to the same page (`auto/<model>/?car=<id>&s=car`) |
| Cost-of-owning ranking (`rating/`) | on the site only, not in the repository | **built** by `scripts/build_rating.js` in `pages.yml` on every deploy, so the numbers always use current prices; locally `make rating` |
| Visit stats for the phone widget | `stats/traffic.json` on the site only, not in the repository | **built** by `scripts/goatcounter_stats.py` in `pages.yml` hourly (needs the `GOATCOUNTER_KEY` secret) |

Generated files (`site/cars.csv`, `site/cars.min.json`) are not edited by hand. The `?v=…` marks next to `styles.css` and `app.js`
in `index.html` are set by `scripts/stamp_assets.py` (on `main`, by a GitHub Action); do not change them by hand either: the next build overwrites the edit,
and CI fails on `--check`.

## Data

Car data is edited in the catalog `data/catalog/` (see its README), and `site/cars.csv` is built from it by `scripts/build_cars.py`. The site first loads `site/cars.min.json`, a packed copy of `cars.csv` (≈ 40% less to download). `scripts/build_site_data.py` builds it: it runs by itself after `build_cars.py` and `sync.sh`, and a GitHub Action rebuilds the file if `cars.csv` changed on `main` without it. Default settings, fuel prices, exchange rates and tariffs are in `site/defaults.json`; its `updated` field sets the year from which car age is counted.

All data files (`site/cars.csv`, the catalog `data/catalog/`, `site/defaults.json`) are described in one schema, [`data/schema.json`](../data/schema.json): columns, types, units, allowed values, sources. The readable version is [`data/SCHEMA.md`](../data/SCHEMA.md) (built from the schema). `python3 scripts/validate_data.py` checks the data against the schema; GitHub runs it on every push and PR. When adding a column or a key in `defaults.json`, describe it in the schema first, then run `python3 scripts/validate_data.py --doc`.

In short about `cars.csv`: one row is one version of a car of one model year; the site groups rows into cards by `brand`, `model`, `generation`, `modification`. Money is in dollars, the unit is in the column name (`_usd`, `_km`, `_mm`, `_m`, `_pct`…), fuel, body and class codes are Latin from a fixed list.

## How the site is built

Three files with no build step: the host serves them as is. `site/index.html` in order:

1. `<head>`: meta tags, icons, font preload. The Archivo font itself lives in `site/fonts/` (OFL licence) and is loaded with `@font-face` at the top of `styles.css`, without Google Fonts.
2. `<link rel="stylesheet" href="styles.css?v=…">`: all styles. Sections in `styles.css` are marked with
   `/* ---- name ---- */` comments (base, brand, phone, post-audit fixes, tour).
3. A small `<script>` right after `<body>`: picks the tab from the address or `localStorage` before the page is shown, so nothing flickers.
4. Markup: the header with tabs, `<main>` with three panes `#pane-browse` (catalog), `#pane-compare` (comparison),
   `#pane-settings` (settings and "How we calculate").
5. `<script src="app.js?v=…">` at the end of `<body>`, a plain script (not `defer` and not a module), so it runs at the same time
   it did when it was inline. `app.js` is one function `(function(){ … })()`, ES5 (`var`, no modules), so it works on old phones too.
   Sections are marked with `// ---- name ----` comments. Table of contents:
   ```
   grep -n '^  // ---- ' site/app.js
   ```
   The main ones: lookup tables (`FUELS`, `TYPES` …) at the top, `DEFAULTS` (default values), `calc()` in the "model" section (the cost calculation), "car data" (reading `cars.min.json`/`cars.csv`),
   "persistence" (`localStorage`), "filtering"/"search", "ranking", "charts", "settings", "tabs", "first-visit tour".
6. The last `<script>`: the GoatCounter visit counter, only on `tachkometr.com.ua`.

The site loads its data itself (`fetch`): first `defaults.json` and `cars.min.json`, and if that is unavailable, `cars.csv`.

### Installable app (PWA)

The site can be installed as an app: on Android and in Chrome/Edge on a computer with the "Встановити застосунок" button in the header
(it appears only when the browser itself offers installation, the `beforeinstallprompt` event), in Firefox on Android via the ⋮ menu → "More" → "Add to Home screen", on iPhone and iPad via
"Share → Add to Home Screen" (in Safari 26 "Share" hides in the "•••" menu, in Safari 27 in the ≡ menu; the hint says so) (in both cases the same button shows the `#installHint` hint). Code: the "installable app" section in `app.js`.

- `site/manifest.webmanifest`: name, colours, icons (`site/icons/`, one of them `maskable` with padding for round Android icons) and shortcuts to "Comparison" and "Settings".
- `site/sw.js`: the offline copy. Every request goes to the network first, as without it; the saved copy answers only when offline.
  So after a merge into `main` the new version appears in the app the next time it is opened online, and nothing in `sw.js`
  needs changing. It saves the page, the `styles.css`/`app.js` of the version the page names (`?v=…`), `defaults.json`,
  `cars.min.json`, fonts and icons. Change `CACHE` only if the way of saving changed: the old copy is then wiped.
- The browser checks (`tests/ui/playwright.config.js`) block the service worker, because it would answer instead of the `page.route()` stubs;
  `tests/ui/pwa.spec.js` turns it on for its offline check.

### Do not break

- **The test hook.** At the end of `app.js`: `window.__TM_TEST__({calc, applyBackendDefaults, initDefaults, …})`.
  `tests/lib/model.js` reads `site/app.js` and runs it in Node with an empty stub instead of the page.
  If you rename these functions or split `app.js` into several files, update the test too.
- **`localStorage` keys:** `car-true-cost-v4` (picked cars and settings; the old `pick` field from the removed "What to buy for my money" panel is ignored), `car-true-cost-v4-tab`, `car-true-cost-v4-howdone` and `car-true-cost-v4-app` (the site was opened as an installed app at least once).
  Changing a key resets what every visitor saved.
- **Section addresses** `#browse`, `#compare`, `#settings`, `#how-…`: the "?" buttons and outside links point to them.
- **The "How we calculate" text.** All formulas and their explanations are on the site, "Налаштування" → "Як ми рахуємо". Each section has its own address, e.g. https://tachkometr.com.ua/#how-dep (depreciation), `#how-rep` (repairs), `#how-data` (data sources); the "?" buttons lead there too. Numbers from the settings are filled in by themselves (`data-dv`, `{…}` in hints), rules in words are not:
  if you change a formula in `calc()` (`app.js`), update the matching `#how-…` section.
- **`cars.csv` columns.** The list and what the site reads from it is in [data/SCHEMA.md](../data/SCHEMA.md). A new column is added in `scripts/build_cars.py`,
  and `build_site_data.py` packs all columns by itself.
- **What is published.** Everything in `site/` is public. Do not put anything there that should not be on the site; a new file the page loads goes there.

## Scripts

All scripts are `python3 scripts/<name>.py`, standard library only. Each one finds the repository path by itself,
so they can be run from any folder.

| Script | When |
|---|---|
| `build_cars.py` | after any change in `data/catalog/`; `--check` in CI |
| `build_site_data.py` | after a change to `cars.csv` (runs by itself from `build_cars.py`); `--check` in CI |
| `set_prices.py` | by hand: electricity, or fuel and exchange rates (see [updating-data.md](updating-data.md)) |
| `ria_prices.py` | updating car prices from AUTO.RIA; needs `RIA_API_KEY`. Afterwards runs `ria_new_years.py`, `build_cars.py` and the test |
| `ria_catalog.py` → `ria_map.py` → `ria_add_missing.py` | adding to the catalog from AUTO.RIA |
| `ria_regen.py` (with `generations_tidy.py`), `ria_new_years.py` | regrouping RIA engines; new model years |
| `popularity.py` | the "Popularity" sort in `defaults.json` |
| `lux_tax_import.py` | once a year: the list of cars subject to the luxury tax → `data/catalog/lux_tax_YYYY.csv` (see [updating-data.md](updating-data.md)) |
| `validate_data.py` | checks the data against `data/schema.json`; `--doc` rebuilds `data/SCHEMA.md` |
| `archive/` | one-off, already run: `catalog_split.py` (split `cars.csv` into the catalog), `accel_from_autoevolution.py` (0–100), `split_index.py` (moved styles and code out of `index.html` into `styles.css` and `app.js`). Kept as the history of where the data came from |
| `stamp_assets.py` | the `?v=…` version marks for `styles.css` and `app.js`, so the browser does not mix a new `index.html` with an old cached `app.js` |
| `mark_env.py` | marks a built copy of the site with its environment (DEV label, noindex, counter, version in the footer); run by the deploy workflows |
| `goatcounter_stats.py` | visit summary for the phone widget; run by `pages.yml` |
| `sync.sh` | copies files exported from a Claude artifact into `site/`: splits the old single-page `index.html` into three files, rebuilds `cars.min.json` and the version marks. It does not copy `cars.csv`: that is built from `data/catalog/`. Commits and pushes nothing: next comes a branch and a PR |

The AUTO.RIA cache defaults to `/mnt/project-files/ria-cache` (the `RIA_CACHE` variable); on another machine set your own folder.

## Code style

Recorded in [.editorconfig](../.editorconfig), most editors pick it up by themselves:
UTF-8, `\n`, 2-space indent in HTML/CSS/JS, 4 in Python, tabs only in the `Makefile`.

- **Language.** The site's interface and the [README](../README.md) are Ukrainian. Everything technical is English: documentation in `docs/`, `tests/` and `data/`,
  code comments and docstrings, script messages, test names, CI step names, commit messages and PR titles.
  Ukrainian stays in the code only where visitors see it (site texts, generated pages) and in the data (generation names, tags and so on).
- **Commits and PRs.** Title as `Area: what changed for the person` (`Compare: …`, `Settings: …`, `Data: …`). One PR, one change.
- **JS** in `app.js`: ES5, as around it (`var`, `function`), no dependencies and no build step.
- **Formatting of `site/app.js` and `site/styles.css`**: Prettier (`.prettierrc.json`, lines up to 120 characters): `make format`
  or `npm run format`. CI checks it on every PR, so run the formatter after an edit.
- **Python**: standard library only. Formatting: `ruff format scripts` (`make format`), CI checks it on every PR.
  `ruff check scripts` (settings in `scripts/ruff.toml`) catches syntax errors, undefined names and unused imports.

## Checks

`make check` runs the same as CI ([check.yml](../.github/workflows/check.yml)):

1. `python3 scripts/validate_data.py`: the catalog matches the schema `data/schema.json`;
1. `python3 scripts/build_cars.py --check`: `site/cars.csv` matches `data/catalog/`;
1. `python3 scripts/build_site_data.py --check`: `site/cars.min.json` matches `site/cars.csv`;
1. `node --test "tests/*.test.js"`: formulas, reference cars, the whole catalog, dates and laws in `defaults.json`;
1. `ruff check scripts` and `ruff format --check scripts`, if `ruff` is installed (`pipx install ruff` or `pip install ruff`).

Separately, CI runs the browser checks (`ui.yml`, Playwright): scenarios on desktop, Android and iPhone; locally `make ui`.
