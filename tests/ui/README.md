# UI checks

[Playwright](https://playwright.dev) opens the site from a local server and presses buttons the way a person does. A JavaScript error on the page fails the test too. Outside addresses are blocked, so no network is needed and the statistics are not spoiled.

## What is checked

| File | What |
|---|---|
| `catalog.spec.ts` | the model list, search, filters and their counts, «Усі» (All), «Скинути» (Reset), sorting, «Показати ще» (Show more) |
| `card.spec.ts` | the model card: choosing the year, generation and modification, ✕ / Esc / "Back", `#car=…` links, «Додати до порівняння» (Add to comparison), the car link, «Схожі авто» (Similar cars) |
| `compare.spec.ts` | an empty comparison, the table and the ranking, years and mileage, per month and hryvnia, removing a car, keeping it after a reload |
| `settings.spec.ts` | own mileage and «↺ Стандарт» (Default), fuel prices, comprehensive insurance, currency, «Скинути все» (Reset all), "?" hints, `#how-…` links |
| `share.spec.ts` | sharing a selection (clipboard on a computer, system menu on a phone), opening `#compare=…`, getting your own list back |
| `share-count.spec.ts` | visits that come from shared links are counted and the mark leaves the address |
| `onboarding.spec.ts` | how a visit starts: plain visit, returning visitor, every kind of link, dead links, the installed app, the install offer (the table in docs/ux.md, «Entry flows»); `npm run test:entry` runs only these |
| `tour.spec.ts` | the first-visit hints: all steps with «Далі» (Next) and by hand, nothing left behind, «Пропустити» (Skip), keys, shown only once, «Показати підказки» (Show hints) |
| `app.spec.ts` | tabs and addresses, the logo, screen width, loading: `cars.csv` when the packed file is missing, the failure message, a mix of old and new files during a deploy |
| `charts.spec.ts` | comparison charts (lines, labels, the hint on tap, the radar) and fuel and charging settings: LPG kit, city/highway, home charging, night tariff |
| `pwa.spec.ts` | the installable app: manifest and icons, «Встановити застосунок» (Chrome's offer, the hint on iPhone), working offline |

Every scenario runs on three screens: desktop (Chrome, 1280×800), Android (Pixel 7, Chrome) and iPhone 13 (Safari/WebKit).

## How to run

Once:

```
npm ci
npx playwright install chromium webkit
```

Then:

```
npm run test:ui                       # scenarios on all three screens
npm run build                         # after every change of the site, before the commands below
npx playwright test -c tests/ui --project=desktop  # desktop only
npx playwright test -c tests/ui card               # only card.spec.ts
npx playwright test -c tests/ui --ui               # a window that shows every step
npm run report                        # the report of the last run
```

Playwright starts the server (`python3 -m http.server 8765 --directory _site`) itself.

## If a check failed in CI

The report (the `ui-report-1…3` artifacts on the run page, one per part of the check) has the steps, a screenshot and a trace of every failed check.

## When you change the site

* Changed a button text, an id or the structure: search for it in `tests/ui/` and update it.
* A new feature: add a scenario to the matching file.
* The checks pick cars from `PREFERRED_CARS` in `helpers.ts`; if one of them disappears from `site/cars.csv`, add another id there.
