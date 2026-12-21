#!/usr/bin/env node
// Link-preview pictures (1200×630 PNG) for the model pages: the model, its typical yearly cost and what it is made of.
// Telegram, Viber, WhatsApp and Facebook show og:image of the page; they do not run scripts, so the picture must be a file.
//
//   node scripts/build_model_pages.js --out DIR && node scripts/render_og_images.js DIR
//
// One font for Latin and Cyrillic (DejaVu Sans, on GitHub's Ubuntu runners): Archivo on the site has no Cyrillic.
// Reads DIR/auto/og-data.json, writes DIR/auto/<slug>/og.png. Needs Playwright (npm ci), as the browser tests do.
"use strict";
const fs = require("fs"),
  path = require("path");
const { chromium } = require("playwright");

const DIR = path.resolve(process.argv[2] || path.join(__dirname, "..", "site"));
const ONLY = process.argv[3] ? process.argv[3].split(",") : null;
const data = JSON.parse(fs.readFileSync(path.join(DIR, "auto", "og-data.json"), "utf8"));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

function html(x) {
  const sum = x.parts.reduce((a, p) => a + p[2], 0);
  const top = x.parts
    .slice()
    .sort((a, b) => b[2] - a[2])
    .slice(0, 4);
  const big = x.name.length > 26 ? 64 : x.name.length > 18 ? 76 : 88;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
*{margin:0;box-sizing:border-box}
body{width:1200px;height:630px;background:#14191e;color:#f4f1e6;font-family:"DejaVu Sans","Liberation Sans",sans-serif;padding:56px 64px;position:relative;overflow:hidden}
.logo{font-weight:800;font-size:34px;letter-spacing:.3px}.logo b{color:#e9b93a}
.k{position:absolute;right:64px;top:60px;font-size:24px;color:#a2abb3}
h1{font-size:${big}px;line-height:1.05;margin-top:54px;font-weight:800}
.y{font-size:30px;color:#a2abb3;margin-top:10px}
.cost{margin-top:34px;display:flex;align-items:baseline;gap:18px}
.cost b{font-size:96px;color:#e9b93a;font-weight:800;line-height:1}
.cost span{font-size:38px;color:#f4f1e6}
.uah{font-size:28px;color:#a2abb3;margin-top:8px}
.bar{position:absolute;left:64px;right:64px;bottom:96px;height:22px;border-radius:11px;overflow:hidden;display:flex}
.lg{position:absolute;left:64px;right:64px;bottom:44px;display:flex;gap:30px;font-size:23px;color:#d5d8db}
.lg i{display:inline-block;width:16px;height:16px;border-radius:4px;margin-right:9px;vertical-align:-1px}
.edge{position:absolute;left:0;top:0;bottom:0;width:10px;background:#e9b93a}
</style></head><body><div class="edge"></div>
<div class="logo">Тачко<b>Метр</b></div><div class="k">скільки авто коштує насправді</div>
<h1>${esc(x.name)}</h1><div class="y">${esc(x.years)} · ${esc(x.fuels)}</div>
<div class="cost"><b>${esc(x.perMonth)}</b><span>на місяць, типово</span></div>
<div class="uah">≈ ${esc(x.perYearUah)} на рік · залежно від версії ${esc(x.range)}</div>
<div class="bar">${x.parts.map(p => `<i style="width:${((p[2] / sum) * 100).toFixed(2)}%;background:${p[1]}"></i>`).join("")}</div>
<div class="lg">${top.map(p => `<span><i style="background:${p[1]}"></i>${esc(p[0].replace(/,.*| чи .*/, ""))}</span>`).join("")}</div>
</body></html>`;
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  let n = 0;
  for (const x of data) {
    if (ONLY && ONLY.indexOf(x.slug) < 0) continue;
    await page.setContent(html(x), { waitUntil: "load" });
    await page.screenshot({ path: path.join(DIR, "auto", x.slug, "og.png"), type: "png" });
    n++;
  }
  await browser.close();
  console.log("og.png: " + n + " pictures");
})();
