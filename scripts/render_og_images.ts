#!/usr/bin/env node
// Draws the pictures of link previews (1200×630 PNG) for the model pages: the model, its typical cost and what it is made of.
// Telegram, Viber, WhatsApp and Facebook do not run scripts, so the picture must be a file.
//
//   node scripts/build_model_pages.ts --out DIR && node scripts/render_og_images.ts DIR [slug,slug…]
//
// Reads DIR/auto/og-data.json, writes DIR/auto/<slug>/og.png. Needs Playwright (npm ci), as the browser tests do.
// The font is DejaVu Sans, which GitHub's Ubuntu runners have: Archivo has no Cyrillic letters.
import type { PreviewData } from "./lib/preview.ts";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "@playwright/test";
import { sum } from "../src/js/logic/numbers.ts";
import { escapeHtml } from "../src/js/ui/text.ts";
import { readText, BUILD_DIR } from "./lib/site.ts";

const DIR = resolve(process.argv[2] ?? BUILD_DIR);
const ONLY = process.argv[3]?.split(",");
const SIZE = { width: 1200, height: 630 };
const TOP_PARTS = 4; // the biggest parts of the cost that fit under the bar

/** The longest name that fits in one line at each font size. */
const NAME_SIZES = [
  { letters: 18, px: 88 },
  { letters: 26, px: 76 },
  { letters: Infinity, px: 64 }
];

const [TOKENS] = readText("site/css/tokens.css").match(/:root \{[^}]*\}/)!;
const STYLE = `${TOKENS}
* { margin: 0; box-sizing: border-box; }
body { position: relative; width: ${SIZE.width}px; height: ${SIZE.height}px; padding: 56px 64px; overflow: hidden;
  background: var(--bg); color: var(--ink); font-family: "DejaVu Sans", "Liberation Sans", sans-serif; }
.edge { position: absolute; inset: 0 auto 0 0; width: 10px; background: var(--accent); }
.logo { font-weight: 800; font-size: 34px; letter-spacing: 0.3px; }
.logo b { color: var(--mark); }
.slogan { position: absolute; right: 64px; top: 60px; font-size: 24px; }
.slogan, .years, .year-cost { color: var(--muted); }
h1 { margin-top: 54px; font-weight: 800; line-height: 1.05; }
.years { margin-top: 10px; font-size: 30px; }
.cost { display: flex; align-items: baseline; gap: 18px; margin-top: 34px; font-size: 38px; }
.cost b { font-size: 96px; font-weight: 800; line-height: 1; }
.year-cost { margin-top: 8px; font-size: 28px; }
.bar { position: absolute; inset: auto 64px 96px; display: flex; height: 22px; border-radius: 11px; overflow: hidden; }
.legend { position: absolute; inset: auto 64px 44px; display: flex; gap: 30px; font-size: 23px; white-space: nowrap; }
.legend i { display: inline-block; width: 16px; height: 16px; margin-right: 9px; border-radius: var(--r-xs); vertical-align: -1px; }`;

function pictureHtml({ name, years, fuels, perMonth, perYear, range, parts }: PreviewData) {
  const total = sum(parts.map(({ amount }) => amount));
  const biggest = [...parts].sort((a, b) => b.amount - a.amount).slice(0, TOP_PARTS);
  const { px } = NAME_SIZES.find(({ letters }) => name.length <= letters)!;
  const stripe = ({ color, amount }: PreviewData["parts"][number]) =>
    `<i style="width:${((amount / total) * 100).toFixed(2)}%;background:var(${color})"></i>`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>${STYLE}</style></head><body><div class="edge"></div>
<div class="logo">Тачко<b>Метр</b></div><div class="slogan">скільки авто коштує насправді</div>
<h1 style="font-size:${px}px">${escapeHtml(name)}</h1><div class="years">${years} · ${fuels}</div>
<div class="cost"><b>${perMonth}</b><span>на місяць, типово</span></div>
<div class="year-cost">≈ ${perYear} на рік · залежно від версії ${range}</div>
<div class="bar">${parts.map(stripe).join("")}</div>
<div class="legend">${biggest.map(({ name: part, color }) => `<span><i style="background:var(${color})"></i>${part}</span>`).join("")}</div>
</body></html>`;
}

const models: PreviewData[] = JSON.parse(readFileSync(join(DIR, "auto/og-data.json"), "utf8"));
const chosen = ONLY ? models.filter(({ slug }) => ONLY.includes(slug)) : models;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: SIZE, deviceScaleFactor: 1 });
for (const model of chosen) {
  await page.setContent(pictureHtml(model), { waitUntil: "load" });
  await page.screenshot({ path: join(DIR, "auto", model.slug, "og.png") });
}
await browser.close();
console.log(`og.png: ${chosen.length} pictures`);
