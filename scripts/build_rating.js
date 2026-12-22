#!/usr/bin/env node
// Builds rating/index.html: which cars cost least to own, by budget, model and fuel. Every sum is counted by the site's own
// code (site/js/logic/cost.js) with the usual settings from defaults.json. Not kept in git: it is built on every publish.
//
//   node scripts/build_rating.js [--out DIR] [--base URL] [--csv FILE]
//
// Writes into DIR (usually site/). When the model pages are already there (scripts/build_model_pages.js), the rows link to
// them and the rating is added to DIR/sitemap.xml. --csv also saves every version with its yearly cost.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { FUELS } from "../site/js/data/labels.js";
import { modelPageUrl, modelSlug } from "../site/js/data/links.js";
import { groupBy, median, minBy } from "../site/js/logic/numbers.js";
import { groupByModel, modelKey } from "../site/js/logic/versions.js";
import { costOf, defaults, popularityOf, state } from "../site/js/store.js";
import { counted, dayText, escapeHtml, formatNumber, yearsText } from "../site/js/ui/text.js";
import { dollars, hryvniaFormats } from "./lib/formats.js";
import { htmlPage, SITE_IMAGE } from "./lib/html.js";
import { totalOf } from "./lib/models.js";
import { openCatalog, option, readJson, SITE_DIR, siteAddress, writeText } from "./lib/site.js";

const OUT = resolve(option("--out", SITE_DIR));
const BASE = siteAddress();
const CSV = option("--csv", "");
const ADDRESS = `${BASE}rating/`;

openCatalog();
const { cars, settings } = state;
const { perMonth } = hryvniaFormats(defaults.rates.UAH);
const { updated } = readJson("site/defaults.json");
const RATING_YEAR = Number(updated.slice(0, 4)) + 1; // the prices of December 2026 make the rating of 2027

// ---- the cars ----

const POPULAR_FROM = 100; // listings on AUTO.RIA: people really buy such cars here
const BUDGETS = [
  { to: 5000, name: "до $5 000" },
  { from: 5000, to: 10000, name: "$5 000 – 10 000" },
  { from: 10000, to: 15000, name: "$10 000 – 15 000" },
  { from: 15000, to: 25000, name: "$15 000 – 25 000" },
  { from: 25000, to: 40000, name: "$25 000 – 40 000" }
];
const TOP_COUNT = 5;
const TOP_MODELS = { count: 20, fromYear: 2014, toYear: 2020, minVersions: 3 };
const TRAP = { from: 11000, to: 14000, popularity: 200 };
const FUEL_BUDGET = { from: 12000, to: 18000 };
const COMPARED_FUELS = ["petrol", "diesel", "hybrid", "phev", "ev"];

const isPlugIn = ({ fuel }) => fuel === "ev" || fuel === "phev";
const costsAtMost =
  ({ from, to }) =>
  ({ price }) =>
    price >= from && price <= to;
/** Repairs and servicing of these were collected by hand, not estimated by class. */
const wellKnownCars = cars.filter((car) => popularityOf(car) >= POPULAR_FROM && !car.estimated);

/** One car per model, picked by the order of cost: sign 1 for the cheapest to own, -1 for the most expensive. */
function topModels(list, sign = 1) {
  const cost = (car) => sign * totalOf(car);
  const picked = [...groupByModel(list).values()].map((versions) => minBy(versions, cost));
  return picked.sort((a, b) => cost(a) - cost(b)).slice(0, TOP_COUNT);
}

const budgets = BUDGETS.map(({ from = 0, to, name }) => {
  const fitting = wellKnownCars.filter(({ price }) => price >= from && price < to);
  return { name, all: topModels(fitting), withoutPlug: topModels(fitting.filter((car) => !isPlugIn(car))) };
});

const popularModels = [...groupByModel(cars).values()]
  .sort((a, b) => popularityOf(b[0]) - popularityOf(a[0]))
  .map((versions) => versions.filter(({ year }) => year >= TOP_MODELS.fromYear && year <= TOP_MODELS.toYear))
  .filter((versions) => versions.length >= TOP_MODELS.minVersions)
  .slice(0, TOP_MODELS.count)
  .map((versions) => ({
    name: `${versions[0].brand} ${versions[0].model}`,
    price: median(versions.map(({ price }) => price)),
    total: median(versions.map(totalOf)),
    cheapest: minBy(versions, totalOf)
  }))
  .sort((a, b) => a.total - b.total);

const sameMoney = cars.filter((car) => popularityOf(car) >= TRAP.popularity && costsAtMost(TRAP)(car));
const trap = {
  expensive: topModels(sameMoney, -1),
  sensible: topModels(sameMoney.filter((car) => !car.estimated && !isPlugIn(car)))
};

const carsByFuel = groupBy(cars.filter(costsAtMost(FUEL_BUDGET)), ({ fuel }) => fuel);
const fuels = COMPARED_FUELS.map((fuel) => {
  const costs = carsByFuel.get(fuel).map(costOf);
  const typical = (valueOf) => median(costs.map(valueOf));
  return {
    fuel,
    count: costs.length,
    energy: typical(({ energy }) => energy),
    care: typical(({ upkeep, fees }) => upkeep + fees),
    depreciation: typical(({ depreciation }) => depreciation),
    total: typical(({ total }) => total)
  };
}).sort((a, b) => a.total - b.total);

// ---- the page ----

const hasPage = (car) => existsSync(join(OUT, "auto", modelSlug(car), "index.html"));
const linkTo = (car) => (hasPage(car) ? modelPageUrl(car, "../") : `../#car=${encodeURIComponent(car.id)}`);

const fuelBadge = (fuel) => `<span class="fuel" style="color:var(--f-${fuel})">${FUELS[fuel].toLowerCase()}</span>`;

/** Without «N-те покоління»: a table row is short. */
function shortCarName({ brand, model, modification, generation }) {
  const isNumbered = generation.includes("покоління");
  return [brand, model, modification, generation && !isNumbered && `(${generation})`].filter(Boolean).join(" ");
}

function carTable(list) {
  const rows = list.map(
    (car, i) =>
      `<tr><td class="place">${i + 1}</td><td><a href="${linkTo(car)}">${escapeHtml(shortCarName(car))}</a> <span class="muted">${car.year}</span> ${fuelBadge(car.fuel)}</td><td class="num">${dollars(car.price)}</td><td class="num"><b>${dollars(totalOf(car))}</b></td><td class="num muted extra">${perMonth(totalOf(car))}</td></tr>`
  );
  return `<div class="table"><table><tr><th></th><th>Авто</th><th class="num">Ціна</th><th class="num">На рік</th><th class="num extra">≈ на місяць</th></tr>${rows.join("")}</table></div>`;
}

const sideBySide = (left, right) => `<div class="two"><div>${left}</div><div>${right}</div></div>`;

function budgetBlock({ name, all, withoutPlug }) {
  const isSame = all.every((car, i) => car === withoutPlug[i]);
  return `<h3>${name}</h3>${isSame ? carTable(all) : sideBySide(carTable(all), carTable(withoutPlug))}`;
}

const popularRow = ({ name, price, total, cheapest }, i) =>
  `<tr><td class="place">${i + 1}</td><td><b>${escapeHtml(name)}</b></td><td class="num">${dollars(price)}</td><td class="num"><b>${dollars(total)}</b></td><td><a href="${linkTo(cheapest)}">${escapeHtml(cheapest.modification)} ${cheapest.year}</a> <span class="muted extra">${dollars(totalOf(cheapest))}</span></td></tr>`;

const fuelRow = ({ fuel, count, energy, care, depreciation, total }) =>
  `<tr><td>${fuelBadge(fuel)}</td><td class="num muted extra">${count}</td><td class="num">${dollars(energy)}</td><td class="num">${dollars(care)}</td><td class="num">${dollars(depreciation)}</td><td class="num"><b>${dollars(total)}</b></td></tr>`;

const budgetText = ({ from, to }) => `${dollars(from)}–${formatNumber(to)}`;

const LOGO = `<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="15" fill="#2A3843"/><g transform="translate(-1.5 -2)"><path d="M12 44A20 20 0 0 1 25.2 25.2" fill="none" stroke="#5B6875" stroke-width="5.5" stroke-linecap="round"/><path d="M29 24.2A20 20 0 0 1 42 26.7" fill="none" stroke="#E6B422" stroke-width="5.5" stroke-linecap="round"/><circle cx="49.5" cy="34" r="9" fill="#E6B422"/><text x="49.5" y="38.3" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="12.5" font-weight="700" fill="#1F2A33">₴</text><path d="M32 44L41.5 38.5" stroke="#E6B422" stroke-width="3.6" stroke-linecap="round"/><circle cx="32" cy="44" r="4.6" fill="#E6B422"/><circle cx="32" cy="44" r="1.8" fill="#1F2A33"/></g></svg>`;
const TABS = [
  ["../#browse", "Каталог", `<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>`],
  [
    "../#compare",
    "Порівняння",
    `<path d="M12 3.5v17M8 20.5h8M4.5 6.5h15"/><path d="M4.8 6.5 2 13.2a3 3 0 0 0 5.6 0zM19.2 6.5l-2.8 6.7a3 3 0 0 0 5.6 0z"/>`
  ],
  ["../#settings", "Налаштування", `<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>`],
  [
    "./",
    `Рейтинг<span class="year">&nbsp;${RATING_YEAR}</span>`,
    `<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>`
  ]
];
const tab = ([address, name, icon]) =>
  `<a href="${address}"${address === "./" ? ' aria-current="page"' : ""}><svg aria-hidden="true" viewBox="0 0 24 24">${icon}</svg>${name}</a>`;

const html = htmlPage({
  title: `Рейтинг ТачкоМетра ${RATING_YEAR}: скільки насправді коштує рік з авто`,
  description: `Які авто найдешевші в утриманні в Україні у ${RATING_YEAR} році: пальне, страховка, ТО, ремонти й знецінення для кожного бюджету до ${dollars(BUDGETS.at(-1).to)}, ${TOP_MODELS.count} найпопулярніших моделей і пастки «дешевого преміуму».`,
  address: ADDRESS,
  image: BASE + SITE_IMAGE.file,
  imageText: SITE_IMAGE.description,
  up: "../",
  bodyClass: "rating",
  body: `<header class="brand"><div class="brand-in">
<a class="home" href="../">${LOGO}<div><b>Тачко<i>Метр</i></b><span>Справжня ціна авто</span></div></a>
<nav class="tabs" aria-label="Розділи">
${TABS.map(tab).join("\n")}
</nav>
</div></header>
<div class="intro">
<h1>Рейтинг ${RATING_YEAR}: скільки насправді коштує рік з авто</h1>
<p class="lead muted">Не ціна на оголошенні, а все разом: пальне чи зарядка, страховка, ТО, шини, ремонти, знецінення, разові витрати на покупку й гроші, які могли б лежати на депозиті. Пораховано тим самим калькулятором, що на сайті, для ${formatNumber(cars.length)} версій авто з українського ринку.</p>
<nav class="contents"><a href="#budget">За бюджетом</a><a href="#popular">Популярні моделі</a><a href="#trap">Пастка «дешевого преміуму»</a><a href="#fuel">Електро чи дизель</a><a href="#how">Як ми рахуємо</a></nav>
</div>
<main>

<h2 id="budget">Найдешевші в утриманні в кожному бюджеті</h2>
<p>Для кожної моделі взято найвигіднішу версію й рік. Ліворуч усі авто, праворуч лише з бензином, дизелем, газом чи гібридом: електро в кожному бюджеті майже завжди виграє, але підходить не всім.</p>
${budgets.map(budgetBlock).join("\n")}

<h2 id="popular">${TOP_MODELS.count} найпопулярніших моделей України</h2>
<p>Моделі, яких найбільше в оголошеннях. «Типова» — середня (медіанна) вартість року для версій ${TOP_MODELS.fromYear}–${TOP_MODELS.toYear} років, «найвигідніша» — найдешевша в утриманні з них.</p>
<div class="table"><table><tr><th></th><th>Модель</th><th class="num">Типова ціна</th><th class="num">Типово на рік</th><th>Найвигідніша версія</th></tr>
${popularModels.map(popularRow).join("\n")}
</table></div>

<h2 id="trap">Пастка «дешевого преміуму»</h2>
<p>За ${budgetText(TRAP)} можна купити свіжий сімейний автомобіль або 15-річний великий позашляховик. Купівля коштує однаково, а рік володіння буває вдвічі дорожчим.</p>
${sideBySide(
  `<h3>Найдорожчі в утриманні за ці гроші</h3>${carTable(trap.expensive)}`,
  `<h3>Найдешевші в утриманні за ці гроші</h3>${carTable(trap.sensible)}`
)}

<h2 id="fuel">Електро, гібрид, бензин чи дизель за ${budgetText(FUEL_BUDGET)}</h2>
<p>Середня (медіанна) вартість року для всіх версій у цьому бюджеті.</p>
<div class="table"><table><tr><th>Пальне</th><th class="num extra">Версій</th><th class="num">Пальне чи заряд</th><th class="num">Страховка, ТО, ремонти</th><th class="num">Знецінення</th><th class="num">Разом на рік</th></tr>
${fuels.map(fuelRow).join("\n")}
</table></div>
<p class="small muted">Разом також містить разові витрати на покупку й втрачений дохід від депозиту, тому це більше, ніж сума трьох колонок.</p>

<div class="box">
<p><b>У вас інший пробіг чи заряджаєте лише на станціях?</b> Рейтинг рахує для середнього водія. У Каталозі виберіть свій бюджет і впорядкуйте авто за вартістю року: вона враховує ваші налаштування.</p>
<p><a class="btn gold" href="../#browse">Підібрати під свій бюджет</a></p>
</div>

<h2 id="how">Як ми рахуємо</h2>
<p>${formatNumber(settings.km)} км на рік, володіння ${yearsText(settings.years)}, ${settings.cityShare}% у місті, електро заряджають удома на ${settings.homeShare}% (нічний тариф), обслуговування на звичайному СТО, без КАСКО. Ціни пального й електрики, курс і суми з законів станом на ${dayText(defaults.pricesDate)} року. У рейтингах за бюджетом і «найдешевших» у пастках — лише версії, для яких ТО й ремонти зібрані вручну, а не оцінені за класом авто, а за бюджетом — ще й лише моделі, яких в оголошеннях щонайменше ${POPULAR_FROM}. Ціни авто орієнтовні. Усі формули — у розділі <a href="../#how-what">«Як ми рахуємо»</a>.</p>
</main>
<footer class="disclaimer">Розрахунки приблизні й не є фінансовою порадою. Перед покупкою перевіряйте конкретне авто.</footer>`
});

writeText(join(OUT, "rating/index.html"), html);

// ---- every version with its cost, for those who want to dig further ----

const CSV_COLUMNS = {
  id: (car) => car.id,
  brand: (car) => car.brand,
  model: (car) => car.model,
  generation: (car) => car.generation,
  modification: (car) => car.modification,
  year: (car) => car.year,
  fuel: (car) => car.fuel,
  body: (car) => car.body,
  price_usd: (car) => car.price,
  total_usd_per_year: (car, cost) => Math.round(cost.total),
  energy_usd: (car, cost) => Math.round(cost.energy),
  running_usd: (car, cost) => Math.round(cost.upkeep + cost.fees),
  depreciation_usd: (car, cost) => Math.round(cost.depreciation),
  opportunity_usd: (car, cost) => Math.round(cost.lostIncome),
  one_off_usd: (car, cost) => Math.round(cost.oneOff),
  listings: popularityOf,
  costs_estimated: (car) => (car.estimated ? 1 : "")
};
const csvField = (value) => (/[",\n]/.test(value) ? `"${String(value).replaceAll('"', '""')}"` : value);

if (CSV) {
  const rows = cars.map((car) => Object.values(CSV_COLUMNS).map((read) => csvField(read(car, costOf(car)))));
  writeText(resolve(CSV), `${[Object.keys(CSV_COLUMNS), ...rows].join("\n")}\n`);
}

// ---- the sitemap of the model pages ----

const sitemapFile = join(OUT, "sitemap.xml");
const hasSitemap = existsSync(sitemapFile);
if (hasSitemap) {
  const sitemap = readFileSync(sitemapFile, "utf8");
  const item = `<url><loc>${ADDRESS}</loc><lastmod>${updated}</lastmod></url>`;
  if (!sitemap.includes(ADDRESS)) writeFileSync(sitemapFile, sitemap.replace("</urlset>", `${item}\n</urlset>`));
}

const linked = budgets.flatMap(({ all, withoutPlug }) => [...all, ...withoutPlug]).filter(hasPage);
console.log(
  `rating/index.html: ${counted(cars.length, ["version", "versions", "versions"])}, rating ${RATING_YEAR}; ` +
    `${new Set(linked).size} cars link to model pages${hasSitemap ? "; added to sitemap.xml" : ""} → ${OUT}`
);
