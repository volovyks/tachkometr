#!/usr/bin/env node
// Static pages for search engines and link previews: one page per model (auto/<slug>/index.html),
// one per brand (auto/<brand>/index.html), a list of all models (auto/index.html) and sitemap.xml.
//
// The site itself is one page whose cards open from "#car=<id>": search engines and messengers never see
// what is after "#", so a car can neither be found on Google nor shared with its own preview. These pages
// are plain HTML with the yearly cost already in the text, computed by the site's own calc() (app.js run in
// Node, as the tests do) with the default settings from defaults.json. Every page links into the app.
//
//   node scripts/build_model_pages.js [--out DIR] [--base URL]
//
// Writes DIR/auto/… and DIR/sitemap.xml (DIR defaults to the repository root), plus DIR/auto/og-data.json,
// the input of scripts/render_og_images.js (a picture per model for link previews).
"use strict";
const fs = require("fs"),
  path = require("path");
const { loadModel, readJson, SITE_DIR } = require("../tests/lib/model.js");

const args = process.argv.slice(2);
const arg = (k, d) => (args.indexOf(k) >= 0 ? args[args.indexOf(k) + 1] : d);
const OUT = path.resolve(arg("--out", SITE_DIR));
// the site's address: the custom domain from CNAME (GitHub Pages reads the same file), otherwise the github.io one
const SITE = fs.existsSync(path.join(SITE_DIR, "CNAME"))
  ? "https://" + fs.readFileSync(path.join(SITE_DIR, "CNAME"), "utf8").trim() + "/"
  : "https://volovyks.github.io/tachkometr/";
const BASE = arg("--base", SITE).replace(/\/?$/, "/");

const defaults = readJson("site/defaults.json");
const m = loadModel({ defaults });
const RATE_UAH = defaults.currency.rates.UAH;
const S = m.sh;
const UPDATED = defaults.updated; // "2026-12-16"
const MONTHS = ["січня", "лютого", "березня", "квітня", "травня", "червня", "липня", "серпня", "вересня", "жовтня", "листопада", "грудня"];
const MONTHS_NOM = ["січень", "лютий", "березень", "квітень", "травень", "червень", "липень", "серпень", "вересень", "жовтень", "листопад", "грудень"];
const monthOf = (d => MONTHS_NOM[+d[1] - 1] + " " + d[0])(UPDATED.split("-")); // «грудень 2026» in titles: the month the numbers are from
const asOf = (d => +d[2] + " " + MONTHS[+d[1] - 1] + " " + d[0])((defaults.pricesDate || UPDATED).split("-")); // date of fuel prices
const POP = defaults.popularity || {};

const FUELS = { petrol: "бензин", diesel: "дизель", lpg: "газ", hybrid: "гібрид", phev: "плагін-гібрид", ev: "електро" };
const BODIES = { suv: "кросовер", hatch: "хетчбек", wagon: "універсал", liftback: "ліфтбек", sedan: "седан", coupe: "купе", mpv: "мінівен", pickup: "пікап" };
const GEARS = { manual: "механіка", auto: "автомат", robot: "робот", cvt: "варіатор", none: "редуктор" };
const SEGS = [
  ["energy", "Пальне чи зарядка", "#e59a4c"],
  ["svc", "ТО, ремонти й шини", "#4f86d6"],
  ["fees", "Страховка, податок, паркування", "#b4bac1"],
  ["depYr", "Знецінення", "#e0646e"],
  ["opp", "Недоотриманий дохід від грошей", "#7ccb96"],
  ["extra", "Разові витрати: купівля й продаж", "#a58ad6"]
];
// addresses and full brand names come from app.js (modelSlug, brandSlug, brandFull), so the app links to the same pages
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const grp = n => Math.round(n).toLocaleString("en-US").replace(/,/g, "\u00A0");
const usd = n => "$" + grp(n);
const uah = n => grp(Math.round((n * RATE_UAH) / 100) * 100) + "\u00A0грн";
// sums as the app shows them by default: hryvnias per month to 100 (as «Поділитися» and the rating), car prices in thousands of hryvnias
const mo = n => grp(Math.round((n * RATE_UAH) / 12 / 100) * 100) + "\u00A0грн";
const moRange = (a, b) => (Math.round((a * RATE_UAH) / 1200) === Math.round((b * RATE_UAH) / 1200) ? mo(a) : mo(a).replace("\u00A0грн", "") + "–" + mo(b));
const kU = n => (n * RATE_UAH < 999500 ? [grp(Math.round((n * RATE_UAH) / 1000)), "тис."] : [((n * RATE_UAH) / 1e6).toFixed(1).replace(".", ","), "млн"]);
const kuah = n => kU(n).join("\u00A0") + "\u00A0грн";
const kuahRange = (a, b) => {
  const x = kU(a),
    y = kU(b);
  if (x[0] === y[0] && x[1] === y[1]) return kuah(a);
  return (x[1] === y[1] ? x[0] : x.join("\u00A0")) + "–" + y.join("\u00A0") + "\u00A0грн";
};
const years = (a, b) => (a === b ? String(a) : a + "–" + b);
const median = xs => {
  const s = xs.slice().sort((a, b) => a - b);
  return s[Math.floor((s.length - 1) / 2)];
};
const plural = (n, one, few, many) =>
  n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many;
const brandName = b => m.api.brandFull(b);
const modelName = (b, mo) => brandName(b) + " " + mo;

// ---- every car with its yearly cost at the default settings ----
const rows = m.cars.map(c => {
  const r = m.calc(c);
  return { c, r, total: r.total };
});
const byModel = new Map();
rows.forEach(x => {
  const k = x.c.brand + "|" + x.c.model;
  if (!byModel.has(k)) byModel.set(k, []);
  byModel.get(k).push(x);
});

const models = [...byModel.entries()].map(([k, xs]) => {
  const [brand, model] = k.split("|");
  const totals = xs.map(x => x.total);
  const med = median(totals);
  // the car the page talks about: the one whose cost is the model's median
  const rep = xs.reduce((a, x) => (Math.abs(x.total - med) < Math.abs(a.total - med) ? x : a));
  const gens = new Map();
  xs.forEach(x => {
    const g = x.c.gen || "";
    if (!gens.has(g)) gens.set(g, []);
    gens.get(g).push(x);
  });
  const genList = [...gens.entries()]
    .map(([g, gx]) => {
      const ys = gx.map(x => x.c.year);
      const vers = new Map();
      gx.forEach(x => {
        const vk = [x.c.mod || x.c.engine, x.c.fuel, x.c.gear].join("|");
        if (!vers.has(vk)) vers.set(vk, []);
        vers.get(vk).push(x);
      });
      return {
        name: g,
        y0: Math.min(...ys),
        y1: Math.max(...ys),
        rows: gx,
        versions: [...vers.values()]
          .map(vx => {
            const vy = vx.map(x => x.c.year),
              newest = vx.reduce((a, x) => (x.c.year > a.c.year ? x : a));
            return {
              label: vx[0].c.mod || vx[0].c.engine,
              fuel: vx[0].c.fuel,
              gear: vx[0].c.gear,
              hp: vx[0].c.hp,
              y0: Math.min(...vy),
              y1: Math.max(...vy),
              p0: Math.min(...vx.map(x => x.c.value)),
              p1: Math.max(...vx.map(x => x.c.value)),
              t0: Math.min(...vx.map(x => x.total)),
              t1: Math.max(...vx.map(x => x.total)),
              id: newest.c.id
            };
          })
          .sort((a, b) => a.t0 - b.t0)
      };
    })
    .sort((a, b) => b.y1 - a.y1 || b.y0 - a.y0);
  const cheapest = xs.reduce((a, x) => (x.total < a.total ? x : a));
  return {
    key: k,
    brand,
    model,
    name: modelName(brand, model),
    slug: m.api.modelSlug(rep.c),
    bslug: m.api.brandSlug(brand),
    rows: xs,
    tMin: Math.min(...totals),
    tMax: Math.max(...totals),
    tMed: med,
    pMin: Math.min(...xs.map(x => x.c.value)),
    pMax: Math.max(...xs.map(x => x.c.value)),
    y0: Math.min(...xs.map(x => x.c.year)),
    y1: Math.max(...xs.map(x => x.c.year)),
    fuels: [...new Set(xs.map(x => x.c.fuel))],
    body: rep.c.body,
    size: rep.c.size,
    rep,
    cheapest,
    gens: genList,
    pop: POP[k] || 0
  };
});
// notes live in cars.csv (the app shows them on the card)
const NOTES = new Map();
{
  const lines = fs.readFileSync(path.join(SITE_DIR, "cars.csv"), "utf8");
  const csv = parseCsv(lines);
  const h = csv[0],
    iId = h.indexOf("id"),
    iN = h.indexOf("notes");
  csv.slice(1).forEach(r => r[iN] && NOTES.set(r[iId], r[iN]));
}
function parseCsv(t) {
  const out = [];
  let row = [],
    f = "",
    q = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) {
      if (ch === '"' && t[i + 1] === '"') (f += '"'), i++;
      else if (ch === '"') q = false;
      else f += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") row.push(f), (f = "");
    else if (ch === "\n") row.push(f), out.push(row), (row = []), (f = "");
    else if (ch !== "\r") f += ch;
  }
  if (f || row.length) row.push(f), out.push(row);
  return out;
}

const slugs = new Map();
models.forEach(x => {
  if (slugs.has(x.slug)) throw new Error("duplicate slug: " + x.slug + " (" + x.key + ", " + slugs.get(x.slug) + ")");
  slugs.set(x.slug, x.key);
});
models.sort((a, b) => b.pop - a.pop || a.name.localeCompare(b.name));

// similar models: same body and class, close typical yearly cost, the most listed first
function similar(x) {
  return models
    .filter(o => o !== x && o.body === x.body && o.size === x.size && Math.abs(o.tMed / x.tMed - 1) < 0.25)
    .slice(0, 6);
}

// ---- HTML ----
// «Поділитися» on a model page and the visit from its link, inside the page's script above (m, t, ev come from it).
// Event names are the app's: "share/page/<slug>" a press, "shared/page-app/<slug>" a pick in the phone's share menu
// (closing the menu is not counted), "shared/page-copy/<slug>" a copied link, "fromshare/page/<slug>" a visit from it.
const PAGE_JS = `var slug=location.pathname.replace(/^.*[/]auto[/]/,"").replace(/[/]$/,"")||"auto",name=document.title.replace(/[:|].*$/,"").trim();
if(t&&t[1]==="car"&&m)ev("fromshare/car/"+decodeURIComponent(m[1]),"Відкрили авто за посиланням (сторінка моделі)");
else if(t&&t[1]==="page")ev("fromshare/page/"+slug,name);
// a link to one version (from «Поділитися» in the app): that version's own cost on top, the same numbers the message had
var sd=document.getElementById("sent-data"),sp=document.querySelector("[data-sent]");
if(m&&sd&&sp){try{var v=JSON.parse(sd.textContent)[decodeURIComponent(m[1])];if(v){
sp.querySelector("b").textContent=v[0];sp.querySelector("[data-sent-sum]").textContent=v[1];sp.hidden=false;}}catch(e){}}
var b=document.querySelector("[data-share]");if(!b)return;
var l=b.querySelector("span"),t0=l.textContent,tm;
function said(x){l.textContent=x;clearTimeout(tm);tm=setTimeout(function(){l.textContent=t0;},2500);}
b.addEventListener("click",function(){
var url=location.origin+location.pathname+"?s=page";
var all=b.getAttribute("data-share")+" "+url;
var copy=function(){if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(all).then(function(){ev("shared/page-copy/"+slug,name);said("✓ Скопійовано");},function(){prompt("Скопіюйте й надішліть:",all);});else prompt("Скопіюйте й надішліть:",all);};
ev("share/page/"+slug,name);
var coarse=matchMedia("(pointer:coarse)").matches;
if(navigator.share&&coarse){if(b._on)return;b._on=1;
navigator.share({title:document.title,text:b.getAttribute("data-share"),url:url}).then(function(){ev("shared/page-app/"+slug,name);},function(e){if(e&&e.name==="AbortError")return;ev("share-error/page/"+slug,(e&&e.name)+": "+(e&&e.message));copy();}).then(function(){b._on=0;});return;}
if(coarse)ev("share-nomenu/page/"+slug,navigator.userAgent);
copy();});`;
const appUrl = id => BASE + (id ? "#car=" + encodeURIComponent(id) : "");
function page({ title, desc, url, img, imgAlt, crumbs, body, depth }) {
  const up = "../".repeat(depth);
  const ld = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c[0], item: c[1] }))
  };
  return `<!doctype html>
<html lang="uk">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<meta name="theme-color" content="#14191E">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="ТачкоМетр">
<meta property="og:locale" content="uk_UA">
<meta property="og:title" content="${esc(title.replace(/ \| ТачкоМетр$/, ""))}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${img}">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(imgAlt)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${img}">
<link rel="icon" type="image/svg+xml" href="${up}favicon.svg">
<link rel="icon" type="image/png" sizes="32x32" href="${up}favicon-32.png">
<link rel="apple-touch-icon" href="${up}apple-touch-icon.png">
<link rel="stylesheet" href="${up}model-pages.css">
<script type="application/ld+json">${JSON.stringify(ld)}</script>
</head>
<body>
<header class="top"><a class="logo" href="${up}">Тачко<b>Метр</b></a><a class="btn" href="${up}">Відкрити калькулятор</a></header>
<nav class="crumbs">${crumbs
    .map((c, i) => (i === crumbs.length - 1 ? `<span>${esc(c[0])}</span>` : `<a href="${c[1]}">${esc(c[0])}</a>`))
    .join(" › ")}</nav>
<main>
${body}
</main>
<footer>Розрахунки приблизні й не є фінансовою порадою. Ціни авто орієнтовні, ціни пального й курси валют станом на ${asOf} року. Перед покупкою перевіряйте конкретне авто. <a href="${up}#how-what">Як ми рахуємо</a> · <a href="${BASE}auto/">Усі моделі</a> · <a href="${BASE}rating/">Рейтинг 2027</a></footer>
<script>
(function(){
// a link to one version (…/?car=<id> or #car=<id>) opens that version in the calculator
var m=/[?#&]car=([^&#]+)/.exec(location.search+location.hash),i,a=document.querySelectorAll("a[data-app]");
if(m)for(i=0;i<a.length;i++)a[i].href=${JSON.stringify(BASE)}+"#car="+m[1];
// a shared link: ?s=car (a car sent from the app) or ?s=page («Поділитися» on this page). Counted once, as the app
// counts it, and taken off the address, so a reload or a copy from the address bar is not counted again
var t=/[?&]s=(car|page)(&|$)/.exec(location.search);
if(t){var rest=location.search.slice(1).split("&").filter(function(x){return !/^s=/.test(x);}).join("&");
try{history.replaceState(null,"",location.pathname+(rest?"?"+rest:"")+location.hash);}catch(e){}}
// visit statistics with GoatCounter, only on the public site (the host of BASE), the same pinned script as on the main page
var gc=null;
if(location.hostname===${JSON.stringify(new URL(BASE).hostname)}){
gc=document.createElement("script");gc.async=true;gc.src="https://gc.zgo.at/count.v5.js";gc.crossOrigin="anonymous";
gc.integrity="sha384-atnOLvQb9t+jTSipvd75X2yginT4PjVbqDdlJAmxMm+wYElFmeR6EmLP5bYeoRVQ";
gc.setAttribute("data-goatcounter","https://tachkometr.goatcounter.com/count");
document.body.appendChild(gc);}
// an event from the first moments waits for the counter script instead of being lost
function ev(p,tt){if(!gc)return;var s=function(){try{window.goatcounter.count({path:p,title:tt,event:true});}catch(e){}};
if(window.goatcounter&&window.goatcounter.count)s();else gc.addEventListener("load",s);}
${PAGE_JS}
})();
</script>
</body>
</html>
`;
}

function bar(r) {
  const parts = SEGS.map(([k, n, col]) => [n, col, Math.max(r[k], 0)]).filter(p => p[2] > 0.5);
  const sum = parts.reduce((a, p) => a + p[2], 0);
  return (
    `<div class="bar">` +
    parts.map(p => `<i style="width:${((p[2] / sum) * 100).toFixed(1)}%;background:${p[1]}"></i>`).join("") +
    `</div><ul class="legend">` +
    parts.map(p => `<li><i style="background:${p[1]}"></i>${esc(p[0])}<b>${mo(p[2])}</b></li>`).join("") +
    `</ul>`
  );
}
const fuelList = fs => fs.map(f => FUELS[f]).join(", ");
const verLabel = (x, v) => [v.label, v.label.toLowerCase().indexOf(FUELS[v.fuel]) >= 0 ? "" : FUELS[v.fuel], GEARS[v.gear], v.hp ? v.hp + " к.с." : ""].filter(Boolean).join(" · ");

// every version of the model by id: its name and its cost as «Поділитися» in the app words it (shareCarText in app.js):
// ≈ hryvnias per month to 100 (the app's default currency and period), from the same parts as «Поділитися» in the app
// (monthOf, parts below zero count as zero)
const PARTS = ["energy", "svc", "fees", "depYr", "opp", "extra"];
function sentSum(r) {
  const month = PARTS.reduce((a, k) => a + Math.max(r[k], 0), 0) / 12;
  return "≈" + grp(Math.round((month * RATE_UAH) / 100) * 100) + "\u00A0грн на місяць";
}
function sentData(x) {
  const o = {};
  x.rows.forEach(y => (o[y.c.id] = [y.c.name + " " + y.c.year, sentSum(y.r)]));
  return JSON.stringify(o).replace(/</g, "\\u003c");
}
function modelPage(x) {
  const url = BASE + "auto/" + x.slug + "/";
  const r = x.rep.r,
    c = x.rep.c;
  const gn = x.gens.filter(g => g.name).length;
  const nVer = x.gens.reduce((a, g) => a + g.versions.length, 0);
  const title = `${x.name}: ${mo(x.tMed)} на місяць утримання · ${monthOf} | ТачкоМетр`;
  const desc =
    `${x.name} ${years(x.y0, x.y1)}: типово ${mo(x.tMed)} на місяць разом з пальним, страховкою, ` +
    `ремонтами й знеціненням, від ${mo(x.tMin)} у найдешевшої версії. Ціни б/у від ${kuah(x.pMin)}. ` +
    (gn > 1 ? gn + " покоління, " : "") +
    nVer +
    " " +
    plural(nVer, "версія", "версії", "версій") +
    ".";
  const notes = [];
  x.gens.forEach(g => {
    const n = g.rows.map(y => NOTES.get(y.c.id)).find(Boolean);
    if (n && notes.indexOf(n) < 0) notes.push([g.name, n]);
  });
  const sim = similar(x);
  const kmS = grp(S.km);
  const body = `
<h1>${esc(x.name)}: ${mo(x.tMed)} на місяць</h1>
<p class="sent" data-sent hidden>Вам надіслали <b></b>: <strong data-sent-sum></strong> з усім, якщо проїжджати ${kmS}&nbsp;км на рік. <a data-app href="${appUrl(c.id)}">Порахувати під себе</a>. Нижче — уся модель.</p>
<script type="application/json" id="sent-data">${sentData(x)}</script>
<p class="lead">Типова ${esc(x.name)} ${years(x.y0, x.y1)} коштує власнику <strong>${mo(x.tMed)} на місяць</strong> (≈&nbsp;${uah(x.tMed)} на рік), якщо проїжджати ${kmS}&nbsp;км і володіти ${S.years} роки: пальне чи зарядка, страховка, ТО й ремонти, знецінення і недоотриманий дохід від грошей. Залежно від року й версії — від ${mo(x.tMin)} до ${mo(x.tMax)} на місяць.</p>
<div class="kpis">
<div><span>На місяць, типово</span><b>${mo(x.tMed)}</b></div>
<div><span>За ${S.years} роки</span><b>${kuah(x.tMed * S.years)}</b></div>
<div><span>Ціна б/у</span><b>${kuahRange(x.pMin, x.pMax)}</b></div>
<div><span>Роки випуску</span><b>${years(x.y0, x.y1)}</b></div>
</div>
<p class="fuels">${x.fuels.map(f => `<span>${esc(FUELS[f])}</span>`).join("")}</p>
<p class="shr"><button type="button" class="btn" data-share="${esc(x.name)}: ${mo(x.tMed)} на місяць з усіма витратами, у ТачкоМетрі"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg><span>Поділитися</span></button></p>
<section class="card">
<h2>З чого складається ${mo(x.rep.total)} на місяць</h2>
<p class="muted">На прикладі: ${esc(c.name)}, ${c.year} рік, ${kuah(c.value)}.</p>
${bar(r)}
<p><a class="btn gold" data-app href="${appUrl(c.id)}">Порахувати під себе</a> <span class="muted">— свій пробіг, ціни пального, страховка, ГБО, кредит</span></p>
</section>
${x.gens
  .map(g => {
    const open = x.gens.length === 1 || g.rows.indexOf(x.rep) >= 0;
    const tMin = Math.min(...g.versions.map(v => v.t0));
    const n = g.versions.length;
    return `<details class="gen"${open ? " open" : ""}>
<summary><h2>${esc(g.name ? x.model + ", " + g.name : x.name)} <span class="muted">${years(g.y0, g.y1)}</span></h2><span class="gsum">${n} ${plural(n, "версія", "версії", "версій")} · від ${mo(tMin)} на місяць</span></summary>
<ul class="vers">
${g.versions
  .map(
    v => `<li><a href="${appUrl(v.id)}"><span class="vn">${esc(verLabel(x, v))}</span><b>${moRange(v.t0, v.t1)}<small>/міс</small></b><span class="vm">${years(v.y0, v.y1)} · ${kuahRange(v.p0, v.p1)} б/у</span></a></li>`
  )
  .join("\n")}
</ul>
</details>`;
  })
  .join("\n")}
${
  notes.length
    ? `<section><h2>На що зважати</h2>${notes.map(n => `<p>${n[0] ? "<b>" + esc(n[0]) + ".</b> " : ""}${esc(n[1])}</p>`).join("\n")}</section>`
    : ""
}
<section>
<h2>Питання</h2>
<h3>Скільки коштує утримання ${esc(x.name)} на місяць?</h3>
<p>Типово ${mo(x.tMed)} на місяць, або ≈ ${uah(x.tMed)} на рік, за ${kmS} км на рік. Сюди входить не лише пальне (${mo(r.energy)} на місяць у прикладі вище), а й страховка, податки, ТО, шини, ремонти і те, на скільки авто дешевшає (${mo(r.depYr)} на місяць).</p>
<h3>Яка ${esc(x.name)} найдешевша в утриманні?</h3>
<p>${esc(x.cheapest.c.name)} ${x.cheapest.c.year} року: ${mo(x.cheapest.total)} на місяць за ціни ${kuah(x.cheapest.c.value)}.</p>
</section>
${
  sim.length
    ? `<section><h2>Схожі моделі</h2><ul class="sim">${sim
        .map(o => `<li><a href="../${o.slug}/"><u>${esc(o.name)}</u><span>${mo(o.tMed)} на місяць</span></a></li>`)
        .join("")}</ul></section>`
    : ""
}
<p class="cta"><a class="btn gold" data-app href="${appUrl(c.id)}">Відкрити ${esc(x.name)} у калькуляторі</a></p>
<p class="muted small">Розрахунок для ${kmS} км на рік, половина — місто, володіння ${S.years} роки, бензин ${usd(S.fuelPrice * RATE_UAH).replace("$", "")} грн/л, ОСЦПВ без КАСКО. Дані оновлено ${asOf} року.</p>`;
  return page({
    title,
    desc,
    url,
    img: url + "og.png",
    imgAlt: `${x.name}: ${mo(x.tMed)} на місяць`,
    crumbs: [
      ["ТачкоМетр", BASE],
      ["Усі моделі", BASE + "auto/"],
      [brandName(x.brand), BASE + "auto/" + x.bslug + "/"],
      [x.model, url]
    ],
    body,
    depth: 2
  });
}

const brands = new Map();
models.forEach(x => {
  if (!brands.has(x.brand)) brands.set(x.brand, []);
  brands.get(x.brand).push(x);
});
function modelList(xs) {
  return `<ul class="sim">${xs.map(o => `<li><a href="${BASE}auto/${o.slug}/">${esc(o.name)}</a><span>${years(o.y0, o.y1)} · ${mo(o.tMed)} на місяць</span></li>`).join("")}</ul>`;
}
function brandPage(b, xs) {
  const bs = m.api.brandSlug(b),
    url = BASE + "auto/" + bs + "/";
  const med = median(xs.map(x => x.tMed));
  return page({
    title: `${brandName(b)}: скільки коштує на рік кожна модель | ТачкоМетр`,
    desc: `${xs.length} ${plural(xs.length, "модель", "моделі", "моделей")} ${brandName(b)} з українського ринку: реальна вартість на рік з пальним, страховкою, ремонтами й знеціненням. Типово ${mo(med)} на місяць.`,
    url,
    img: BASE + "og-image.png",
    imgAlt: "ТачкоМетр: скільки авто коштує насправді",
    crumbs: [
      ["ТачкоМетр", BASE],
      ["Усі моделі", BASE + "auto/"],
      [brandName(b), url]
    ],
    body: `<h1>${esc(brandName(b))}: скільки коштує на рік</h1><p class="lead">Вартість володіння за рік для ${xs.length} ${plural(xs.length, "моделі", "моделей", "моделей")} ${esc(brandName(b))}, від найпопулярніших на AUTO.RIA.</p>${modelList(xs)}`,
    depth: 2
  });
}
function indexPage() {
  const url = BASE + "auto/";
  return page({
    title: "Усі моделі: скільки коштує на рік кожне авто | ТачкоМетр",
    desc: `${models.length} моделей авто з українського ринку: реальна вартість на рік з пальним, страховкою, ремонтами й знеціненням.`,
    url,
    img: BASE + "og-image.png",
    imgAlt: "ТачкоМетр: скільки авто коштує насправді",
    crumbs: [
      ["ТачкоМетр", BASE],
      ["Усі моделі", url]
    ],
    body:
      `<h1>Скільки коштує на рік кожне авто</h1><p class="lead">${models.length} моделей, ${m.cars.length.toLocaleString("uk-UA")} версій ${Math.min(...models.map(x => x.y0))}–${Math.max(...models.map(x => x.y1))} років. Популярні:</p>` +
      modelList(models.slice(0, 24)) +
      `<h2>Усі марки</h2><ul class="brands">${[...brands.keys()]
        .sort((a, b) => brandName(a).localeCompare(brandName(b)))
        .map(b => `<li><a href="${BASE}auto/${m.api.brandSlug(b)}/">${esc(brandName(b))}</a> <span class="muted">${brands.get(b).length}</span></li>`)
        .join("")}</ul>`,
    depth: 1
  });
}

// ---- write ----
const write = (rel, s) => {
  const f = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, s);
};
fs.rmSync(path.join(OUT, "auto"), { recursive: true, force: true });
models.forEach(x => write("auto/" + x.slug + "/index.html", modelPage(x)));
brands.forEach((xs, b) => {
  const bs = m.api.brandSlug(b);
  if (slugs.has(bs)) throw new Error("a brand and a model with one slug: " + bs);
  write("auto/" + bs + "/index.html", brandPage(b, xs));
});
write("auto/index.html", indexPage());
write(
  "auto/og-data.json",
  JSON.stringify(
    models.map(x => ({
      slug: x.slug,
      name: x.name,
      years: years(x.y0, x.y1),
      perMonth: mo(x.tMed),
      perYearUah: uah(x.tMed),
      range: moRange(x.tMin, x.tMax),
      fuels: fuelList(x.fuels),
      parts: SEGS.map(([k, n, col]) => [n, col, Math.max(x.rep.r[k], 0)])
    }))
  )
);
const urls = [BASE, BASE + "auto/"]
  .concat([...brands.keys()].map(b => BASE + "auto/" + m.api.brandSlug(b) + "/"))
  .concat(models.map(x => BASE + "auto/" + x.slug + "/"));
write(
  "sitemap.xml",
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    urls.map(u => `<url><loc>${u}</loc><lastmod>${UPDATED}</lastmod></url>`).join("\n") +
    `\n</urlset>\n`
);
console.log(`auto/: ${models.length} models, ${brands.size} brands; sitemap.xml: ${urls.length} addresses → ${OUT}`);
