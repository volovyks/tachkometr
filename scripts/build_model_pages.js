#!/usr/bin/env node
// Static pages for search engines and link previews: a page per model (auto/<model>/) and per brand (auto/<brand>/),
// the list of all models (auto/) and sitemap.xml.
//
// The site itself is one page whose cards open from "#car=<id>", and search engines and messengers never see what is after
// "#". These pages are plain HTML with the cost already in the text, counted by the site's own code (site/js/logic/cost.js)
// with the usual settings from defaults.json. Every page links into the site. Their script is site/js/model-page.js.
//
//   node scripts/build_model_pages.js [--out DIR] [--base URL]
//
// Writes into DIR (usually site/), and also DIR/auto/og-data.json, from which scripts/render_og_images.js draws
// the pictures for link previews.
import { rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { fullBrandName } from "../site/js/data/brands.js";
import { FUELS } from "../site/js/data/labels.js";
import { brandSlug } from "../site/js/data/links.js";
import { COST_PARTS } from "../site/js/logic/cost.js";
import { groupBy, median, sum } from "../site/js/logic/numbers.js";
import { costOf, defaults, state } from "../site/js/store.js";
import { COST_PART_VIEW, shortPartName } from "../site/js/ui/cost-parts.js";
import { fullName } from "../site/js/ui/names.js";
import { counted, dayText, escapeHtml, formatNumber, monthText, NBSP, plural, yearSpan } from "../site/js/ui/text.js";
import { hryvniaFormats } from "./lib/formats.js";
import { htmlPage, SITE_IMAGE, SITE_NAME } from "./lib/html.js";
import { allModels, checkAddresses, similarModels, totalOf } from "./lib/models.js";
import { openCatalog, option, readJson, SITE_DIR, siteAddress, writeText } from "./lib/site.js";

const OUT = resolve(option("--out", SITE_DIR));
const BASE = siteAddress();
const POPULAR_COUNT = 24; // models on the page of all models

openCatalog();
const { settings } = state;
const { perMonth, perMonthRange, perYear, price, priceRange, perLitre } = hryvniaFormats(defaults.rates.UAH);
const { updated } = readJson("site/defaults.json");
const pricesDay = dayText(defaults.pricesDate);

const GEARBOXES = { manual: "механіка", auto: "автомат", robot: "робот", cvt: "варіатор", none: "редуктор" };
const VERSION_FORMS = ["версія", "версії", "версій"];
const MODEL_FORMS = ["модель", "моделі", "моделей"];
const YEAR_FORMS = ["рік", "роки", "років"];

const fuelName = (fuel) => FUELS[fuel].toLowerCase();
const pageAddress = (slug = "") => `${BASE}auto/${slug && `${slug}/`}`;
const cardAddress = (car) => `${BASE}#car=${encodeURIComponent(car.id)}`;

const years = `${settings.years} ${plural(settings.years, YEAR_FORMS)}`;
const km = `${formatNumber(settings.km)}${NBSP}км`;

// ---- the frame ----

/** path: [name, address] of every page from the main one to this one. */
function catalogPage({ path, body, ...page }) {
  const up = "../".repeat(new URL(page.address).pathname.slice(new URL(BASE).pathname.length).split("/").length - 1);
  const breadcrumbs = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: path.map(([name, item], i) => ({ "@type": "ListItem", position: i + 1, name, item }))
  };
  const links = path.slice(0, -1).map(([name, address]) => `<a href="${address}">${escapeHtml(name)}</a>`);
  return htmlPage({
    ...page,
    up,
    title: `${page.title} | ${SITE_NAME}`,
    shareTitle: page.title,
    head: `<script type="application/ld+json">${JSON.stringify(breadcrumbs)}</script>\n`,
    body: `<header class="top"><a class="logo" href="${up}">Тачко<b>Метр</b></a><a class="btn" href="${up}">Відкрити калькулятор</a></header>
<nav class="crumbs">${[...links, `<span>${escapeHtml(path.at(-1)[0])}</span>`].join(" › ")}</nav>
<main>
${body}
</main>
<footer class="disclaimer">Розрахунки приблизні й не є фінансовою порадою. Ціни авто орієнтовні, ціни пального й курси валют станом на ${pricesDay} року. Перед покупкою перевіряйте конкретне авто. <a href="${up}#how-what">Як ми рахуємо</a> · <a href="${pageAddress()}">Усі моделі</a> · <a href="${BASE}rating/">Рейтинг 2027</a></footer>`
  });
}

const mainPath = [SITE_NAME, BASE];
const allPath = ["Усі моделі", pageAddress()];
const siteImage = { image: BASE + SITE_IMAGE.file, imageText: SITE_IMAGE.description };

function modelList(models) {
  const items = models.map(
    ({ slug, name, cars, typicalCost }) =>
      `<li><a href="${pageAddress(slug)}">${escapeHtml(name)}<span>${yearSpan(cars)} · ${perMonth(typicalCost)} на місяць</span></a></li>`
  );
  return `<ul class="models">${items.join("")}</ul>`;
}

// ---- a model ----

/** The cost of every version, for links that «Поділитися» in the site sends: the same words as in shareCarText(). */
function sentVersions(cars) {
  const versions = cars.map((car) => [car.id, [fullName(car), `≈${perMonth(totalOf(car))} на місяць`]]);
  return JSON.stringify(Object.fromEntries(versions)).replaceAll("<", "\\u003c");
}

function costBar(cost) {
  const total = sum(COST_PARTS.map((part) => cost[part]));
  const parts = COST_PARTS.filter((part) => cost[part] > 0).map((part) => ({
    part,
    color: `var(${COST_PART_VIEW[part].color})`
  }));
  const stripes = parts.map(
    ({ part, color }) => `<i style="width:${((cost[part] / total) * 100).toFixed(1)}%;background:${color}"></i>`
  );
  const legend = parts.map(
    ({ part, color }) =>
      `<li><i style="background:${color}"></i>${COST_PART_VIEW[part].name}<b>${perMonth(cost[part])}</b></li>`
  );
  return `<div class="bar">${stripes.join("")}</div><ul class="legend">${legend.join("")}</ul>`;
}

function versionLabel({ modification, engine, fuel, gearbox, hp }) {
  const name = modification || engine;
  const isFuelNamed = name.toLowerCase().includes(fuelName(fuel));
  return [name, !isFuelNamed && fuelName(fuel), GEARBOXES[gearbox], hp && `${hp} к.с.`].filter(Boolean).join(" · ");
}

function versionRow({ example, newest, cars, cost, price: carPrice }) {
  return `<li><a href="${cardAddress(newest)}"><u>${escapeHtml(versionLabel(example))}</u><b>${perMonthRange(cost.from, cost.to)}<small>/міс</small></b><span>${yearSpan(cars)} · ${priceRange(carPrice.from, carPrice.to)} б/у</span></a></li>`;
}

function generationBlock({ name, cars, versions, cost }, model) {
  const isOpen = cars.includes(model.example);
  const title = name ? `${model.model}, ${name}` : model.name;
  return `<details class="gen"${isOpen ? " open" : ""}>
<summary><h2>${escapeHtml(title)} <span class="muted">${yearSpan(cars)}</span></h2><span>${counted(versions.length, VERSION_FORMS)} · від ${perMonth(cost.from)} на місяць</span></summary>
<ul class="versions">
${versions.map(versionRow).join("\n")}
</ul>
</details>`;
}

/** What to look at when buying: one note per generation. */
function notesBlock(generations) {
  const notes = new Map(); // a note that several generations share is said once
  for (const { name, cars } of generations) {
    const note = cars.find((car) => car.note)?.note;
    if (note && !notes.has(note)) notes.set(note, name);
  }
  const lines = [...notes].map(([note, name]) => `<p>${name && `<b>${escapeHtml(name)}.</b> `}${escapeHtml(note)}</p>`);
  return lines.length ? `<section><h2>На що зважати</h2>${lines.join("\n")}</section>` : "";
}

const SHARE_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg>`;

function modelPage(model, models) {
  const { cars, example, cheapest, typicalCost, generations } = model;
  const name = escapeHtml(model.name);
  const typical = perMonth(typicalCost);
  const address = pageAddress(model.slug);
  const cost = costOf(example);
  const generationCount = generations.filter((generation) => generation.name).length;
  const versionCount = sum(generations.map(({ versions }) => versions.length));
  const similar = similarModels(model, models);
  const calculate = `<a class="btn gold" data-app href="${cardAddress(example)}">Порахувати під себе</a>`;
  return catalogPage({
    title: `${model.name}: ${typical} на місяць утримання · ${monthText(updated)}`,
    description:
      `${model.name} ${yearSpan(cars)}: типово ${typical} на місяць разом з пальним, страховкою, ` +
      `ремонтами й знеціненням, від ${perMonth(model.cost.from)} у найдешевшої версії. Ціни б/у від ${price(model.price.from)}. ` +
      `${generationCount > 1 ? `${generationCount} покоління, ` : ""}${counted(versionCount, VERSION_FORMS)}.`,
    address,
    image: `${address}og.png`,
    imageText: `${model.name}: ${typical} на місяць`,
    path: [
      mainPath,
      allPath,
      [fullBrandName(model.brand), pageAddress(brandSlug(model.brand))],
      [model.model, address]
    ],
    body: `
<h1>${name}: ${typical} на місяць</h1>
<p class="sent" data-sent hidden>Вам надіслали <b data-sent-name></b>: <strong data-sent-sum></strong> з усім, якщо проїжджати ${km} на рік. <a data-app href="${cardAddress(example)}">Порахувати під себе</a>. Нижче — уся модель.</p>
<script type="application/json" id="sent-data">${sentVersions(cars)}</script>
<p class="lead">Типова ${name} ${yearSpan(cars)} коштує власнику <strong>${typical} на місяць</strong> (≈${NBSP}${perYear(typicalCost)} на рік), якщо проїжджати ${km} і володіти ${years}: пальне чи зарядка, страховка, ТО й ремонти, знецінення і недоотриманий дохід від грошей. Залежно від року й версії — від ${perMonth(model.cost.from)} до ${perMonth(model.cost.to)} на місяць.</p>
<div class="kpis">
<div><span>На місяць, типово</span><b>${typical}</b></div>
<div><span>За ${years}</span><b>${price(typicalCost * settings.years)}</b></div>
<div><span>Ціна б/у</span><b>${priceRange(model.price.from, model.price.to)}</b></div>
<div><span>Роки випуску</span><b>${yearSpan(cars)}</b></div>
</div>
<p class="fuels">${model.fuels.map((fuel) => `<span>${fuelName(fuel)}</span>`).join("")}</p>
<p><button type="button" class="btn share" data-share="${name}: ${typical} на місяць з усіма витратами, у ТачкоМетрі">${SHARE_ICON}<span>Поділитися</span></button></p>
<section class="card">
<h2>З чого складається ${perMonth(cost.total)} на місяць</h2>
<p class="muted">На прикладі: ${escapeHtml(example.name)}, ${example.year} рік, ${price(example.price)}.</p>
${costBar(cost)}
<p>${calculate} <span class="muted">— свій пробіг, ціни пального, страховка, ГБО</span></p>
</section>
${generations.map((generation) => generationBlock(generation, model)).join("\n")}
${notesBlock(generations)}
<section>
<h2>Питання</h2>
<h3>Скільки коштує утримання ${name} на місяць?</h3>
<p>Типово ${typical} на місяць, або ≈ ${perYear(typicalCost)} на рік, за ${km} на рік. Сюди входить не лише пальне (${perMonth(cost.energy)} на місяць у прикладі вище), а й страховка, податки, ТО, шини, ремонти і те, на скільки авто дешевшає (${perMonth(cost.depreciation)} на місяць).</p>
<h3>Яка ${name} найдешевша в утриманні?</h3>
<p>${escapeHtml(cheapest.name)} ${cheapest.year} року: ${perMonth(totalOf(cheapest))} на місяць за ціни ${price(cheapest.price)}.</p>
</section>
${similar.length ? `<section><h2>Схожі моделі</h2>${modelList(similar)}</section>` : ""}
<p><a class="btn gold" data-app href="${cardAddress(example)}">Відкрити ${name} у калькуляторі</a></p>
<p class="muted small">Розрахунок для ${km} на рік, ${settings.cityShare}% їзди в місті, володіння ${years}, бензин ${perLitre(settings.fuelPrice)}/л, ОСЦПВ без КАСКО. Дані оновлено ${pricesDay} року.</p>`
  });
}

// ---- brands and all models ----

function brandPage(brand, models) {
  const name = fullBrandName(brand);
  const address = pageAddress(brandSlug(brand));
  const typical = perMonth(median(models.map(({ typicalCost }) => typicalCost)));
  return catalogPage({
    title: `${name}: скільки коштує на рік кожна модель`,
    description: `${counted(models.length, MODEL_FORMS)} ${name} з українського ринку: реальна вартість на рік з пальним, страховкою, ремонтами й знеціненням. Типово ${typical} на місяць.`,
    address,
    ...siteImage,
    path: [mainPath, allPath, [name, address]],
    body: `<h1>${escapeHtml(name)}: скільки коштує на рік</h1><p class="lead">Вартість володіння за рік для ${counted(models.length, ["моделі", "моделей", "моделей"])} ${escapeHtml(name)}, від найпопулярніших на AUTO.RIA.</p>${modelList(models)}`
  });
}

function allModelsPage(models, brands) {
  const brandItems = [...brands]
    .map(([brand, ownModels]) => ({ name: fullBrandName(brand), slug: brandSlug(brand), count: ownModels.length }))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(
      ({ name, slug, count }) =>
        `<li><a href="${pageAddress(slug)}">${escapeHtml(name)}</a> <span class="muted">${count}</span></li>`
    );
  return catalogPage({
    title: "Усі моделі: скільки коштує на рік кожне авто",
    description: `${counted(models.length, MODEL_FORMS)} авто з українського ринку: реальна вартість на рік з пальним, страховкою, ремонтами й знеціненням.`,
    address: pageAddress(),
    ...siteImage,
    path: [mainPath, allPath],
    body: `<h1>Скільки коштує на рік кожне авто</h1><p class="lead">${counted(models.length, MODEL_FORMS)}, ${counted(state.cars.length, VERSION_FORMS)} ${yearSpan(state.cars)} років. Популярні:</p>${modelList(models.slice(0, POPULAR_COUNT))}<h2>Усі марки</h2><ul class="brands">${brandItems.join("")}</ul>`
  });
}

function sitemap(addresses) {
  const items = addresses.map((address) => `<url><loc>${address}</loc><lastmod>${updated}</lastmod></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${items.join("\n")}
</urlset>
`;
}

/** What scripts/render_og_images.js draws on the preview of a model. */
const previewData = ({ slug, name, cars, typicalCost, cost, fuels, example }) => ({
  slug,
  name,
  years: yearSpan(cars),
  fuels: fuels.map(fuelName).join(", "),
  perMonth: perMonth(typicalCost),
  perYear: perYear(typicalCost),
  range: perMonthRange(cost.from, cost.to),
  parts: COST_PARTS.map((part) => ({
    name: shortPartName(part),
    color: COST_PART_VIEW[part].color,
    amount: costOf(example)[part]
  }))
});

// ---- write ----

const models = allModels();
const brands = groupBy(models, ({ brand }) => brand);
checkAddresses(models);

rmSync(join(OUT, "auto"), { recursive: true, force: true });
const writePage = (slug, html) => writeText(join(OUT, "auto", slug, "index.html"), html);
for (const model of models) writePage(model.slug, modelPage(model, models));
for (const [brand, ownModels] of brands) writePage(brandSlug(brand), brandPage(brand, ownModels));
writePage("", allModelsPage(models, brands));
writeText(join(OUT, "auto/og-data.json"), JSON.stringify(models.map(previewData)));

const slugs = [...[...brands.keys()].map(brandSlug), ...models.map(({ slug }) => slug)];
const addresses = [BASE, pageAddress(), ...slugs.map(pageAddress)];
writeText(join(OUT, "sitemap.xml"), sitemap(addresses));
console.log(
  `auto/: ${models.length} models, ${brands.size} brands; sitemap.xml: ${addresses.length} addresses → ${OUT}`
);
