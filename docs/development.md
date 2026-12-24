# Development

| Read | When |
|---|---|
| this file | you change the code |
| [ux.md](ux.md) | you add a button, a dialog, a message |
| [design-tokens.md](design-tokens.md) | you write CSS |
| [updating-data.md](updating-data.md) | prices, tariffs and laws change |
| [data/catalog/README.md](../data/catalog/README.md) | you edit cars |
| [tests/README.md](../tests/README.md), [tests/ui/README.md](../tests/ui/README.md) | a test fails, or you add one |

## Start

```
make serve    # the site on http://localhost:8000 (it does not open from file://)
make check    # everything CI checks except the browser
make ui       # browser tests; npm ci first
make build    # after a change in data/catalog/ or site/css, site/js
make format   # Prettier and ruff
```

Python 3.12 and Node 22, no packages to install. `ruff` and Playwright are only for `make lint` and `make ui`. Without `make`, take the commands from the [Makefile](../Makefile).

## Layout

```
site/        the whole public site, served as is: nothing private goes here
  css/       tokens.css, then a file per section of the site; pages.css is for the static pages
  js/        native modules, no bundler; the layers are below
data/        the car catalog (source of truth) and the schema of all data
scripts/     Python: data and deploy; Node: static pages
tests/       calculation and data; tests/ui/ is the browser
docs/        documentation
```

These files are built, never edited by hand. CI fails when they are stale:

| File | Built by |
|---|---|
| `site/cars.csv` | `build_cars.py` from `data/catalog/` |
| `site/cars.min.json` | `build_site_data.py` from `cars.csv`; the site loads it first, `cars.csv` is the spare |
| `?v=…` marks, the import map and preloads in `site/index.html` | `stamp_assets.py` |
| `data/SCHEMA.md` | `validate_data.py --doc` from `data/schema.json` |
| `auto/`, `rating/`, `sitemap.xml`, `stats/` | the deploy; not in the repository |

## Layers

```
data/  →  logic/  →  store.js  →  ui/
```

| Layer | What it does | What it must not do |
|---|---|---|
| `js/data/` | downloads and reads files, codes and their names, saved state | know the page |
| `js/logic/` | counts, filters, searches: pure functions of what they are given | load, save or draw anything |
| `js/store.js` | keeps the catalog, settings, filters and the comparison; caches the cost of every car | draw |
| `js/ui/` | shows the state and changes it through the store | do price arithmetic |

A layer imports only from the left; `tests/layers.test.js` checks it. `js/main.js` only starts the parts.

**All price arithmetic is in two files**, because the site is in JavaScript and the catalog is built in Python:

- `site/js/logic/cost.js`: the yearly cost. `ownershipCost(car, terms)` adds up six parts, each a function of its own. `costTerms(settings, tariffs)` makes `terms`.
- `scripts/pricing.py`: what goes into the catalog, that is depreciation and repairs of estimated cars and prices by engine power.

**A change on the page** goes one way: a press → a function of the store → `render()` in `ui/view.js`, which runs the renderers registered by the parts of the page.

Sums inside the code are US dollars per year. Currency and period are applied only on the way to the screen (`ui/money.js`).

## How to

| To change | Do |
|---|---|
| a formula | `logic/cost.js`, its test in `tests/formulas.test.js`, the matching `#how-…` paragraph in `index.html`; then [update the references](../tests/README.md) |
| a number of the calculation | `tariffs` in `site/defaults.json` if it is a price or a rate; a named constant in `cost.js` if it is a rule |
| an explanation | `#how` in `index.html`, the «?» notes in `ui/help-texts.js`. Numbers come from `ui/examples.js`: `<span data-number="name">` or `{name}` |
| a setting | the field in `index.html` (`data-field`, `data-setting`), the default in `defaults.json`, its use in `cost.js` |
| a filter | `logic/filters.js`, names in `ui/catalog/filter-names.js` |
| a column of the catalog | `data/schema.json`, `scripts/build_cars.py`, `js/data/cars.js` |
| a key of `defaults.json` | `data/schema.json`, then `validate_data.py --doc` |

## Do not break

- **Saved state**: the `localStorage` keys in `js/data/storage.js` and the names of settings inside them (`gbo`, `kasko`, `svcMode` …). A renamed key loses what every visitor saved.
- **Addresses**: `#browse`, `#compare`, `#settings`, `#how-…`, `#car=`, `#compare=`, the old `#my=`, the marks `?s=…`, model pages `auto/<model>/` (`modelSlug()` in `js/data/links.js`). They are in shared links and in Google.
- **Names of visit events** in `ui/analytics.js`: the statistics continue under them.
- **Offline copy** (`site/sw.js`): the network always goes first, so a deploy needs no change there. Change `CACHE` only when the way of saving changes.

## Code style

- A name says what it is; a comment says why. No bare numbers: a named constant, a token in CSS, a tariff in `defaults.json`.
- JavaScript for browsers since 2020, no dependencies. Python with the standard library only.
- Prettier and ruff format everything; CI checks it.
- English everywhere except what visitors read and the data.
- Titles of commits and PRs: `Area: what changed for the person`. One PR, one change.

## Environments and releases

| Branch | Address | Deployed by |
|---|---|---|
| `develop` | dev.tachkometr.com.ua | `env-deploy.yml`, Cloudflare Pages |
| `main` | tachkometr.com.ua | `pages.yml`, GitHub Pages |

- **Work**: a branch from `develop`, a PR into `develop` with auto-merge. It merges when `check-ok` and `ui-ok` are green. Bring `develop` into the branch only on a conflict.
- **Release**: check dev, then a PR `develop` → `main`. `release.yml` tags it by date and deploys.
- **Urgent fix**: `hotfix/…` from `main`, a PR into `main`, then the same commit into `develop`.
- Dev is marked and closed to search engines, and its visits do not reach the real statistics (`mark_env.py`).
- `pages-trigger.yml` runs the production deploy hourly, always with the workflow of `main`: a change to `pages.yml` works only after a release.
- If the model pages or the rating fail to build, the deploy stops and the previous site stays. Without preview pictures it goes on.

One-time setup of a deploy is described at the top of its workflow.

## Scripts

Every script says what it does and how to run it at its top. They can be run from any folder.

| Script | When |
|---|---|
| `validate_data.py`, `build_cars.py`, `build_site_data.py`, `stamp_assets.py` | after a change, through `make`; `--check` in CI |
| `set_prices.py`, `fuel_prices.py`, `popularity.py`, `lux_tax_import.py` | prices and laws: [updating-data.md](updating-data.md) |
| `ria_prices.py`, `ria_catalog.py`, `ria_map.py`, `ria_add_missing.py`, `ria_new_years.py`, `ria_regen.py` | cars from AUTO.RIA: [the catalog](../data/catalog/README.md) |
| `build_model_pages.js`, `build_rating.js`, `render_og_images.js` | static pages, with the site's own calculation |
| `render_brand_images.js` | after a change of the logo (`site/favicon.svg`, the same drawing is inline in `index.html`) or the colours: icons and the link preview |
| `mark_env.py`, `goatcounter_stats.py` | deploys |

Shared modules: `catalog.py` (tables and AUTO.RIA codes), `site_defaults.py` (`defaults.json`), `pricing.py` (price arithmetic), `lux_tax.py`, `lib/` for Node.
