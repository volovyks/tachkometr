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
make serve    # builds the site and opens it on http://localhost:8000; run it again after a change
make check    # everything CI checks except the browser, the types included
make ui       # browser tests
make build    # the site into _site/, without serving it
make data     # after a change in data/catalog/
make format   # Prettier and ruff
```

Python 3.12 and Node 22.18 or newer. `make` installs the npm packages by itself: the TypeScript compiler, and Playwright for `make ui`. `ruff` is only for `make lint`. Without `make`, take the commands from the [Makefile](../Makefile).

## Layout

```
site/        the public files of the site, copied as is: nothing private goes here
  css/       tokens.css, then a file per section of the site; pages.css is for the static pages
src/js/      the code of the site in TypeScript; the layers are below
_site/       the built site: what is served and deployed; not in the repository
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
| `_site/`: a copy of `site/`, the code as JavaScript, the `?v=…` marks and the import map in `index.html` | `build_site.py` |
| `data/SCHEMA.md` | `validate_data.py --doc` from `data/schema.json` |
| `_site/auto/`, `_site/rating/`, `_site/sitemap.xml`, `_site/stats/` | the deploy, after `build_site.py` |

## Layers

```
data/  →  logic/  →  store.ts  →  ui/
```

| Layer | What it does | What it must not do |
|---|---|---|
| `src/js/data/` | downloads and reads files, codes and their names, saved state | know the page |
| `src/js/logic/` | counts, filters, searches: pure functions of what they are given | load, save or draw anything |
| `src/js/types.ts` | the types all layers share: a car, the settings, the tariffs | have code |
| `src/js/store.ts` | keeps the catalog, settings, filters and the comparison; caches the cost of every car | draw |
| `src/js/ui/` | shows the state and changes it through the store | do price arithmetic |

A layer imports only from the left; `tests/layers.test.ts` checks it. `src/js/main.ts` only starts the parts.

**All price arithmetic is in two files**, because the site is in TypeScript and the catalog is built in Python:

- `src/js/logic/cost.ts`: the yearly cost. `ownershipCost(car, terms)` adds up six parts, each a function of its own. `costTerms(settings, tariffs)` makes `terms`.
- `scripts/pricing.py`: what goes into the catalog, that is depreciation and repairs of estimated cars and prices by engine power.

**A change on the page** goes one way: a press → a function of the store → `render()` in `ui/view.ts`, which runs the renderers registered by the parts of the page.

Sums inside the code are US dollars per year. Currency and period are applied only on the way to the screen (`ui/money.ts`).

## How to

| To change | Do |
|---|---|
| a formula | `logic/cost.ts`, its test in `tests/formulas.test.ts`, the matching `#how-…` paragraph in `index.html`; then [update the references](../tests/README.md) |
| a number of the calculation | `tariffs` in `site/defaults.json` if it is a price or a rate; a named constant in `cost.ts` if it is a rule |
| an explanation | `#how` in `index.html`, the «?» notes in `ui/help-texts.ts`. Numbers come from `ui/examples.ts`: `<span data-number="name">` or `{name}` |
| a setting | the field in `index.html` (`data-field`, `data-setting`), the default in `defaults.json`, its use in `cost.ts` |
| a filter | `logic/filters.ts`, names in `ui/catalog/filter-names.ts` |
| a column of the catalog | `data/schema.json`, `scripts/build_cars.py`, `src/js/data/cars.ts` |
| a key of `defaults.json` | `data/schema.json`, then `validate_data.py --doc` |

## Do not break

- **Saved state**: the `localStorage` keys in `src/js/data/storage.ts` and the names of settings inside them (`gbo`, `kasko`, `svcMode` …). A renamed key loses what every visitor saved.
- **Addresses**: `#browse`, `#compare`, `#settings`, `#how-…`, `#car=`, `#compare=`, the old `#my=`, the marks `?s=…`, model pages `auto/<model>/` (`modelSlug()` in `src/js/data/links.ts`). They are in shared links and in Google.
- **Names of visit events** in `ui/analytics.ts`: the statistics continue under them.
- **Offline copy** (`site/sw.js`): the network always goes first, so a deploy needs no change there. Change `CACHE` only when the way of saving changes.

## Code style

- A name says what it is; a comment says why. No bare numbers: a named constant, a token in CSS, a tariff in `defaults.json`.
- TypeScript for browsers since 2020, strict and without `any`, no dependencies on the page. The compiler only erases the types, file by file, so no `enum` and no other syntax that needs translation: Node runs the same files in the tests. Imports name the `.ts` file. Python with the standard library only.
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
| `validate_data.py`, `build_cars.py`, `build_site_data.py` | after a change in the data, through `make data`; `--check` in CI |
| `build_site.py` | builds `_site/`, through `make`; `stamp_assets.py` is its part that sets the version marks |
| `set_prices.py`, `fuel_prices.py`, `popularity.py`, `lux_tax_import.py` | prices and laws: [updating-data.md](updating-data.md) |
| `ria_prices.py`, `ria_catalog.py`, `ria_map.py`, `ria_add_missing.py`, `ria_new_years.py`, `ria_regen.py` | cars from AUTO.RIA: [the catalog](../data/catalog/README.md) |
| `build_model_pages.ts`, `build_rating.ts`, `render_og_images.ts` | static pages, with the site's own calculation |
| `render_brand_images.ts` | after a change of the logo (`site/favicon.svg`, the same drawing is inline in `index.html`) or the colours: icons and the link preview |
| `mark_env.py`, `goatcounter_stats.py` | deploys |

Shared modules: `catalog.py` (tables and AUTO.RIA codes), `site_defaults.py` (`defaults.json`), `pricing.py` (price arithmetic), `lux_tax.py`, `lib/` for Node.
