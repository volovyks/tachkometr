#!/usr/bin/env node
// Builds rating/index.html: the yearly ranking of cars by the real cost of owning them.
// Every number comes from the site's own calc() (loaded from app.js the same way the tests do),
// with the default settings from defaults.json: 15 000 km a year, 3 years of ownership, today's fuel prices.
// Not kept in git: .github/workflows/pages.yml builds it on every publish, so it always matches today's prices.
//   node scripts/build_rating.js [--out DIR] [--base URL] [--csv FILE]
// Writes DIR/rating/index.html (DIR defaults to the repository root). When DIR already has the model pages
// (auto/<slug>/, scripts/build_model_pages.js), rows link to them, and rating/ is added to DIR/sitemap.xml.
// --csv also writes every version with its yearly cost.
"use strict";
const fs = require("fs"), path = require("path");
const {loadModel, ROOT} = require("../tests/lib/model");

const args = process.argv.slice(2);
const arg = (k, d) => (args.indexOf(k) >= 0 ? args[args.indexOf(k) + 1] : d);
const OUT = path.resolve(arg("--out", ROOT));
const BASE = arg("--base", "https://volovyks.github.io/tachkometr/").replace(/\/?$/, "/");
const CSV = arg("--csv", "");

const m = loadModel();
const D = m.defaults, sh = m.sh;
const UAH = D.currency.rates.UAH;
const POP = D.popularity || {};
const YEAR = Number(D.updated.slice(0, 4)) + 1; // prices of December 2026 -> "ranking 2027"
const MIN_POP = 100; // only models with at least this many listings: cars people actually buy here

// one row per version of a car, with the site's own yearly cost
const rows = m.cars.map(c => {
  const r = m.calc(c);
  return {c, r, key: c.brand + "|" + c.model, pop: POP[c.brand + "|" + c.model] || 0};
});

const fmt = n => Math.round(n).toLocaleString("uk-UA").replace(/\s/g, "\u202f");
const usd = n => "$" + fmt(n);
const uahMonth = n => fmt(Math.round(n * UAH / 12 / 100) * 100) + "\u00a0грн";
const esc = s => String(s).replace(/[&<>"]/g, ch => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[ch]));
const FUEL = {petrol: "бензин", diesel: "дизель", hybrid: "гібрид", phev: "плагін-гібрид", ev: "електро", lpg: "газ"};
const name = c => [c.brand, c.model, c.mod].filter(Boolean).join(" ") + (c.gen && !/покоління/.test(c.gen) ? " (" + c.gen + ")" : "");
// the model's page when it was built (same slug as scripts/build_model_pages.js), otherwise the car's card in the app
const BRAND_FULL = {VW: "Volkswagen", Mercedes: "Mercedes-Benz", ZAZ: "ЗАЗ"};
const UA = {а: "a", б: "b", в: "v", г: "h", ґ: "g", д: "d", е: "e", є: "ye", ж: "zh", з: "z", и: "y", і: "i", ї: "yi", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "kh", ц: "ts", ч: "ch", ш: "sh", щ: "shch", ь: "", ю: "yu", я: "ya", "’": "", "'": ""};
const slug = s => s.toLowerCase().replace(/[а-яієїґ’']/g, ch => UA[ch] ?? ch).normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
  .replace(/&/g, " and ").replace(/\+/g, " plus ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const modelSlug = c => slug((BRAND_FULL[c.brand] || c.brand) + " " + c.model);
const hasPage = c => fs.existsSync(path.join(OUT, "auto", modelSlug(c), "index.html"));
const link = c => hasPage(c) ? "../auto/" + modelSlug(c) + "/?car=" + encodeURIComponent(c.id) : "../#car=" + encodeURIComponent(c.id);
const med = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

// the cheapest version of each model in a group, cheapest models first
function bestPerModel(list, n){
  const best = new Map();
  for (const x of list) if (!best.has(x.key) || x.r.total < best.get(x.key).r.total) best.set(x.key, x);
  return [...best.values()].sort((a, b) => a.r.total - b.r.total).slice(0, n);
}

const BUDGETS = [[0, 5000, "до $5 000"], [5000, 10000, "$5 000 – 10 000"], [10000, 15000, "$10 000 – 15 000"], [15000, 25000, "$15 000 – 25 000"], [25000, 40000, "$25 000 – 40 000"]];
const known = rows.filter(x => x.pop >= MIN_POP && !x.c.est); // repairs and servicing collected by hand, not estimated from the class
const inBudget = (lo, hi) => known.filter(x => x.c.value >= lo && x.c.value < hi);

const budgets = BUDGETS.map(([lo, hi, label]) => ({
  label,
  all: bestPerModel(inBudget(lo, hi), 5),
  ice: bestPerModel(inBudget(lo, hi).filter(x => !["ev", "phev"].includes(x.c.fuel)), 5)
}));

// the 20 models most listed in Ukraine: a typical 2014–2020 car
const popular = Object.entries(POP).sort((a, b) => b[1] - a[1]).map(([k]) => k)
  .map(k => ({k, L: rows.filter(x => x.key === k && x.c.year >= 2014 && x.c.year <= 2020)}))
  .filter(x => x.L.length >= 3).slice(0, 20)
  .map(({k, L}) => {
    const cheapest = L.reduce((a, b) => b.r.total < a.r.total ? b : a);
    return {k, n: L.length, total: med(L.map(x => x.r.total)), price: med(L.map(x => x.c.value)), min: cheapest};
  }).sort((a, b) => a.total - b.total);

// same money, very different year: an old big premium SUV against a 2016–2018 family car
const TRAP_LO = 11000, TRAP_HI = 14000;
const trapPool = rows.filter(x => x.pop >= 200 && x.c.value >= TRAP_LO && x.c.value <= TRAP_HI);
const traps = (() => {
  const worst = new Map();
  for (const x of trapPool) if (!worst.has(x.key) || x.r.total > worst.get(x.key).r.total) worst.set(x.key, x);
  return [...worst.values()].sort((a, b) => b.r.total - a.r.total).slice(0, 5);
})();
const sensible = bestPerModel(trapPool.filter(x => !x.c.est && !["ev", "phev"].includes(x.c.fuel)), 5);

// by fuel at the same budget
const FUEL_LO = 12000, FUEL_HI = 18000;
const byFuel = ["petrol", "diesel", "hybrid", "phev", "ev"].map(f => {
  const L = rows.filter(x => x.c.fuel === f && x.c.value >= FUEL_LO && x.c.value <= FUEL_HI);
  const p = k => med(L.map(x => x.r[k]));
  return {f, n: L.length, total: p("total"), energy: p("energy"), other: p("other"), dep: p("depYr")};
}).sort((a, b) => a.total - b.total);

// ---------- HTML ----------
const carRow = (x, i) => `<tr><td class="n">${i + 1}</td><td><a href="${link(x.c)}">${esc(name(x.c))}</a> <span class="y">${x.c.year}</span> <span class="f f-${x.c.fuel}">${FUEL[x.c.fuel]}</span></td><td class="num">${usd(x.c.value)}</td><td class="num b">${usd(x.r.total)}</td><td class="num m">${uahMonth(x.r.total)}</td></tr>`;
const head = `<tr><th></th><th>Авто</th><th class="num">Ціна</th><th class="num">На рік</th><th class="num m">≈ на місяць</th></tr>`;
const table = list => `<table>${head}${list.map(carRow).join("")}</table>`;

const s = sh;
const html = `<!DOCTYPE html>
<html lang="uk">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<title>Рейтинг ТачкоМетра ${YEAR}: скільки насправді коштує рік з авто</title>
<meta name="description" content="Які авто найдешевші в утриманні в Україні у ${YEAR} році: пальне, страховка, ТО, ремонти й знецінення для кожного бюджету від $1 000 до $40 000.">
<meta property="og:title" content="Рейтинг ТачкоМетра ${YEAR}: скільки насправді коштує рік з авто">
<meta property="og:description" content="Найдешевші в утриманні авто в кожному бюджеті, 20 найпопулярніших моделей України й пастки «дешевого преміуму».">
<meta name="theme-color" content="#14191E">
<link rel="canonical" href="${BASE}rating/">
<meta property="og:type" content="website">
<meta property="og:site_name" content="ТачкоМетр">
<meta property="og:url" content="${BASE}rating/">
<meta property="og:image" content="${BASE}og-image.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:locale" content="uk_UA">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${BASE}og-image.png">
<link rel="icon" type="image/svg+xml" href="../favicon.svg">
<link rel="icon" type="image/png" sizes="32x32" href="../favicon-32.png">
<link rel="apple-touch-icon" href="../apple-touch-icon.png">
<link rel="manifest" href="../manifest.webmanifest">
<style>
@font-face{font-family:"Archivo";font-weight:300 800;font-stretch:62% 125%;font-display:swap;src:url(../fonts/archivo-latin.woff2) format("woff2");unicode-range:U+0000-00FF,U+2000-206F,U+20AC,U+2212}
:root{--bg:#1b1d20;--surface:#232629;--ink:#eceeef;--muted:#a2abb3;--line:#353a3f;--accent:#e9b93a;--on-accent:#1b1b1b;--brand-bg:#14191e;
--f-petrol:#8fb0c9;--f-diesel:#b9b96a;--f-hybrid:#6db38a;--f-ev:#e9b93a;--f-lpg:#d27e9a;--f-phev:#b59be0;--brand-ink:#f4f1e6;--brand-muted:#b7c0c8;--brand-line:rgba(255,255,255,.14);color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 "Archivo",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
/* the app's own header (index.html .brand + .tabs), as links: the page reads as one more tab of the app */
.brand{background:var(--brand-bg);color:var(--brand-ink);border-bottom:3px solid var(--accent)}
.brand-in{max-width:1280px;margin:0 auto;padding:1.2rem 1.25rem 0;display:flex;flex-wrap:wrap;align-items:center;gap:.4rem 1.1rem}
.home{display:flex;align-items:center;gap:1.1rem;color:inherit;text-decoration:none}
.home svg{width:58px;height:58px;flex:none;filter:drop-shadow(0 2px 6px rgba(0,0,0,.25))}
.home b.t{display:block;font-size:clamp(1.8rem,3.2vw,2.5rem);font-weight:780;font-stretch:92%;letter-spacing:-.015em;line-height:1.02;color:#fff}
.home b.t i{font-style:normal;color:var(--accent)}
.home span{display:block;margin-top:.3rem;color:var(--accent);font-weight:600}
.tabs{display:flex;gap:.25rem;margin-left:auto;align-self:flex-end;overflow-x:auto}
.tabs a{display:flex;align-items:center;gap:.45rem;padding:.65rem 1rem .7rem;border-bottom:3px solid transparent;margin-bottom:-3px;color:var(--brand-muted);text-decoration:none;font-weight:600;font-size:.95rem;white-space:nowrap}
.tabs a:hover{color:var(--brand-ink)}
.tabs a[aria-current]{color:var(--brand-ink);border-bottom-color:var(--brand-ink)}
.tabs svg{width:1em;height:1em;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.intro{padding:24px 0 4px}
.w{max-width:880px;margin:0 auto}
h1{font-size:1.9rem;line-height:1.2;margin:.2em 0 .3em}
h2{font-size:1.35rem;margin:2.2em 0 .4em}
h3{font-size:1rem;margin:1.4em 0 .4em;color:var(--muted);font-weight:600}
p{margin:.5em 0}
.lead{color:var(--muted);max-width:44em}
main{padding:8px 20px 48px}
a{color:var(--accent)}
table{width:100%;border-collapse:collapse;margin:.4em 0 1em;background:var(--surface);border-radius:10px;overflow:hidden}
th,td{padding:8px 10px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}
th{font-size:.78rem;color:var(--muted);font-weight:600}
tr:last-child td{border-bottom:0}
td a{color:var(--ink);text-decoration:none;font-weight:600}
td a:hover{color:var(--accent);text-decoration:underline}
.num{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
.b{font-weight:700}
.m,.y,.n{color:var(--muted)}
.n{width:1.5em}
.f{display:inline-block;font-size:.72rem;padding:0 6px;border-radius:999px;border:1px solid;white-space:nowrap}
.f-petrol{color:var(--f-petrol)}.f-diesel{color:var(--f-diesel)}.f-hybrid{color:var(--f-hybrid)}.f-ev{color:var(--f-ev)}.f-lpg{color:var(--f-lpg)}.f-phev{color:var(--f-phev)}
.two{display:grid;grid-template-columns:1fr 1fr;gap:16px}
.two .m{display:none}
.two h3{margin-top:.2em}
.cta{display:inline-block;background:var(--accent);color:var(--on-accent);font-weight:700;text-decoration:none;padding:10px 18px;border-radius:8px;margin:.6em 0}
.note{font-size:.85rem;color:var(--muted)}
.box{background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:12px 16px;margin:1em 0}
nav.toc{display:flex;flex-wrap:wrap;gap:4px 16px}nav.toc a{white-space:nowrap}
@media (max-width:899px){.tabs{margin-left:-1rem;flex-basis:calc(100% + 1rem)}}
@media (max-width:640px){.two{grid-template-columns:1fr}.m{display:none}th,td{padding:7px 6px}h1{font-size:1.5rem}.home svg{width:46px;height:46px}.tabs{gap:0}.tabs a{flex:1;justify-content:center;padding:.6rem .3rem .65rem;font-size:.85rem}.tabs svg{display:none}.tabs .yr{display:none}}
</style>
</head>
<body>
<header class="brand"><div class="brand-in">
<a class="home" href="../"><svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="15" fill="#2A3843"/><g transform="translate(-1.5 -2)"><path d="M12 44A20 20 0 0 1 25.2 25.2" fill="none" stroke="#5B6875" stroke-width="5.5" stroke-linecap="round"/><path d="M29 24.2A20 20 0 0 1 42 26.7" fill="none" stroke="#E6B422" stroke-width="5.5" stroke-linecap="round"/><circle cx="49.5" cy="34" r="9" fill="#E6B422"/><text x="49.5" y="38.3" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="12.5" font-weight="700" fill="#1F2A33">₴</text><path d="M32 44L41.5 38.5" stroke="#E6B422" stroke-width="3.6" stroke-linecap="round"/><circle cx="32" cy="44" r="4.6" fill="#E6B422"/><circle cx="32" cy="44" r="1.8" fill="#1F2A33"/></g></svg><div><b class="t">Тачко<i>Метр</i></b><span>Справжня ціна авто</span></div></a>
<nav class="tabs" aria-label="Розділи">
<a href="../#browse"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/></svg>Каталог</a>
<a href="../#compare"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 2.8l2.85 5.78 6.38.93-4.62 4.5 1.09 6.35L12 17.36l-5.7 3 1.09-6.35-4.62-4.5 6.38-.93z"/></svg>Порівняння</a>
<a href="../#settings"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/></svg>Налаштування</a>
<a href="./" aria-current="page"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/></svg>Рейтинг<span class="yr">&nbsp;${YEAR}</span></a>
</nav>
</div></header>
<div class="w intro" style="padding-left:20px;padding-right:20px">
<h1>Рейтинг ${YEAR}: скільки насправді коштує рік з авто</h1>
<p class="lead">Не ціна на оголошенні, а все разом: пальне чи зарядка, страховка, ТО, шини, ремонти, знецінення, разові витрати на покупку й гроші, які могли б лежати на депозиті. Пораховано тим самим калькулятором, що на сайті, для ${fmt(rows.length)} версій авто з українського ринку.</p>
<nav class="toc"><a href="#budget">За бюджетом</a><a href="#popular">Популярні моделі</a><a href="#trap">Пастка «дешевого преміуму»</a><a href="#fuel">Електро чи дизель</a><a href="#how">Як рахували</a></nav>
</div>
<main class="w">

<h2 id="budget">Найдешевші в утриманні в кожному бюджеті</h2>
<p>Для кожної моделі взято найвигіднішу версію й рік. Ліворуч усі авто, праворуч лише з бензином, дизелем, газом чи гібридом: електро в кожному бюджеті майже завжди виграє, але підходить не всім.</p>
${budgets.map(b => b.all.every((x, i) => b.ice[i] === x) ? `<h3>${b.label}</h3>${table(b.all)}` : `<h3>${b.label}</h3><div class="two"><div>${table(b.all)}</div><div>${table(b.ice)}</div></div>`).join("\n")}

<h2 id="popular">20 найпопулярніших моделей України</h2>
<p>Моделі, яких найбільше в оголошеннях. «Типова» — середня (медіанна) вартість року для версій 2014–2020 років, «найвигідніша» — найдешевша в утриманні з них.</p>
<table><tr><th></th><th>Модель</th><th class="num">Типова ціна</th><th class="num">Типово на рік</th><th>Найвигідніша версія</th></tr>
${popular.map((p, i) => `<tr><td class="n">${i + 1}</td><td><b>${esc(p.k.replace("|", " "))}</b></td><td class="num">${usd(p.price)}</td><td class="num b">${usd(p.total)}</td><td><a href="${link(p.min.c)}">${esc(p.min.c.mod)} ${p.min.c.year}</a> <span class="m">${usd(p.min.r.total)}</span></td></tr>`).join("\n")}
</table>

<h2 id="trap">Пастка «дешевого преміуму»</h2>
<p>За ${usd(TRAP_LO)}–${fmt(TRAP_HI)} можна купити свіжий сімейний автомобіль або 15-річний великий позашляховик. Купівля коштує однаково, а рік володіння буває вдвічі дорожчим.</p>
<div class="two"><div><h3>Найдорожчі в утриманні за ці гроші</h3>${table(traps)}</div><div><h3>Найдешевші в утриманні за ці гроші</h3>${table(sensible)}</div></div>

<h2 id="fuel">Електро, гібрид, бензин чи дизель за ${usd(FUEL_LO)}–${fmt(FUEL_HI)}</h2>
<p>Середня (медіанна) вартість року для всіх версій у цьому бюджеті.</p>
<table><tr><th>Пальне</th><th class="num">Версій</th><th class="num">Пальне чи заряд</th><th class="num">Страховка, ТО, ремонти</th><th class="num">Знецінення</th><th class="num">Разом на рік</th></tr>
${byFuel.map(f => `<tr><td><span class="f f-${f.f}">${FUEL[f.f]}</span></td><td class="num m">${f.n}</td><td class="num">${usd(f.energy)}</td><td class="num">${usd(f.other)}</td><td class="num">${usd(f.dep)}</td><td class="num b">${usd(f.total)}</td></tr>`).join("\n")}
</table>
<p class="note">Разом також містить разові витрати на покупку й втрачений дохід від депозиту, тому це більше, ніж сума трьох колонок.</p>

<div class="box">
<p><b>У вас інший пробіг чи заряджаєте лише на станціях?</b> Рейтинг рахує для середнього водія. У Каталозі панель «Що взяти за мої гроші» підбере найдешевші в утриманні авто під ваш бюджет і ваші налаштування.</p>
<a class="cta" href="../#browse">Підібрати під свій бюджет</a>
</div>

<h2 id="how">Як рахували</h2>
<p>${fmt(s.km)} км на рік, володіння ${s.years} роки, ${s.cityShare}% у місті, електро заряджають удома на ${s.homeShare}% (нічний тариф), обслуговування на звичайному СТО, без КАСКО. Ціни пального й електрики, курс і суми з законів станом на ${D.updated.split("-").reverse().join(".")}. У рейтингах за бюджетом і пастках «найдешевших» — лише моделі, яких в оголошеннях щонайменше ${MIN_POP}, і лише версії, для яких ТО й ремонти зібрані вручну, а не оцінені за класом авто. Ціни авто орієнтовні. Усі формули — у розділі <a href="../#how-what">«Як ми рахуємо»</a>.</p>
<p class="note">Розрахунки приблизні й не є фінансовою порадою. Перед покупкою перевіряйте конкретне авто.</p>
</main>
<!-- visits: the same pinned GoatCounter script as index.html -->
<script data-goatcounter="https://tachkometr.goatcounter.com/count" async src="https://gc.zgo.at/count.v5.js" crossorigin="anonymous" integrity="sha384-atnOLvQb9t+jTSipvd75X2yginT4PjVbqDdlJAmxMm+wYElFmeR6EmLP5bYeoRVQ"></script>
</body>
</html>
`;

const out = path.join(OUT, "rating");
fs.mkdirSync(out, {recursive: true});
fs.writeFileSync(path.join(out, "index.html"), html);

// all versions with their yearly cost, for anyone who wants to dig further
const cols = ["id", "brand", "model", "generation", "modification", "year", "fuel", "body", "price_usd", "total_usd_per_year", "energy_usd", "running_usd", "depreciation_usd", "opportunity_usd", "one_off_usd", "listings", "costs_estimated"];
const q = v => /[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : v;
const csv = [cols.join(",")].concat(rows.map(({c, r, pop}) => [c.id, c.brand, c.model, c.gen, c.mod, c.year, c.fuel, c.body, c.value,
  Math.round(r.total), Math.round(r.energy), Math.round(r.other), Math.round(r.depYr), Math.round(r.opp), Math.round(r.extra), pop, c.est ? 1 : ""].map(q).join(","))).join("\n") + "\n";
if (CSV) fs.writeFileSync(CSV, csv);

// the model pages' sitemap, when they were built first
const map = path.join(OUT, "sitemap.xml");
let inMap = false;
if (fs.existsSync(map)){
  const xml = fs.readFileSync(map, "utf8"), loc = `<loc>${BASE}rating/</loc>`;
  inMap = true;
  if (!xml.includes(loc)) fs.writeFileSync(map, xml.replace("</urlset>", `<url>${loc}<lastmod>${D.updated}</lastmod></url>\n</urlset>`));
}
const linked = new Set([...budgets.flatMap(b => b.all.concat(b.ice)), ...traps, ...sensible].filter(x => hasPage(x.c)).map(x => x.c.id)).size;
console.log(`rating/index.html: ${rows.length} versions, ranking ${YEAR}; ${linked} rows link to model pages${inMap ? "; added to sitemap.xml" : ""} → ${OUT}`);
