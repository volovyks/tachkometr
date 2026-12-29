#!/usr/bin/env node
// Draws the pictures of the brand from site/favicon.svg and the colours of the site: the icons of the installed app and
// site/og-image.png, the link preview of the main page. Run it by hand after a change of the logo or the colours, commit the pictures.
//
//   node scripts/render_brand_images.ts
//
// Needs Playwright (npm ci), as the browser tests do.
import type { Car } from "../src/js/types.ts";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { COST_PARTS } from "../src/js/logic/cost.ts";
import { costOf, defaults, state } from "../src/js/store.ts";
import { COST_PART_VIEW, partShares } from "../src/js/ui/cost-parts.ts";
import { formatNumber } from "../src/js/ui/text.ts";
import { hryvniaFormats } from "./lib/formats.ts";
import { allModels } from "./lib/models.ts";
import { openCatalog, readText, SITE_DIR } from "./lib/site.ts";

const LOGO = readText("site/favicon.svg");
const [TOKENS] = readText("site/css/tokens.css").match(/:root \{[^}]*\}/)!;
/** The tile without round corners: iOS and Android cut the corners themselves. */
const SQUARE_LOGO = LOGO.replace(/ rx="\d+"/, "");

/** scale: the share of the picture the logo takes; the maskable icon keeps the drawing inside the circle Android may cut. */
const ICONS = [
  { file: "favicon-32.png", size: 32, logo: LOGO },
  { file: "icons/icon-192.png", size: 192, logo: LOGO },
  { file: "icons/icon-512.png", size: 512, logo: LOGO },
  { file: "apple-touch-icon.png", size: 180, logo: SQUARE_LOGO },
  { file: "icons/icon-maskable-512.png", size: 512, logo: SQUARE_LOGO, scale: 0.8 }
];
const PREVIEW = { file: "og-image.png", width: 1200, height: 630 };
const PREVIEW_MODELS = ["nissan-leaf", "skoda-octavia", "bmw-x5"];
const ROUNDING = 100;

const browser = await chromium.launch();

async function draw({ file, width, height, html }: { file: string; width: number; height: number; html: string }) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  await page.setContent(`<!doctype html><meta charset="utf-8">${html}`, { waitUntil: "load" });
  await page.screenshot({ path: join(SITE_DIR, file), omitBackground: true });
  await page.close();
}

for (const { file, size, logo, scale = 1 } of ICONS) {
  const [tile] = logo.match(/(?<=<rect[^>]*fill=")[^"]+/)!;
  const background = scale < 1 ? tile : "transparent";
  await draw({
    file,
    width: size,
    height: size,
    html: `<style>body{margin:0;height:${size}px;display:grid;place-items:center;background:${background}}svg{width:${size * scale}px;height:${size * scale}px}</style>${logo}`
  });
}

openCatalog();
const models = allModels();
const examples = PREVIEW_MODELS.map((slug) => models.find((model) => model.slug === slug)!.example);
const longest = Math.max(...examples.map((car) => costOf(car).total));
const { perMonth } = hryvniaFormats(defaults.rates.UAH);

function carRow(car: Car) {
  const cost = costOf(car);
  const stripes = partShares(cost).map(
    ({ part, share }) => `<i style="width:${share * 100}%;background:var(${COST_PART_VIEW[part].color})"></i>`
  );
  return `<div class="car"><span>${car.brand} ${car.model} ${car.year}</span><b>${perMonth(cost.total)}<small>/міс</small></b>
<div class="bar" style="width:${(cost.total / longest) * 100}%">${stripes.join("")}</div></div>`;
}

const versions = formatNumber(Math.floor(state.cars.length / ROUNDING) * ROUNDING);
const legend = COST_PARTS.map(
  (part) =>
    `<span><i style="background:var(${COST_PART_VIEW[part].color})"></i>${COST_PART_VIEW[part].inPicture}</span>`
);
await draw({
  ...PREVIEW,
  html: `<style>${TOKENS}
* { box-sizing: border-box; margin: 0; }
body { width: ${PREVIEW.width}px; height: ${PREVIEW.height}px; padding: 64px 72px; background: var(--brand-bg);
  color: var(--brand-ink); font-family: "Liberation Sans", Arial, sans-serif; }
header { display: flex; align-items: center; gap: 34px; }
header svg { width: 150px; height: 150px; }
h1 { font-size: 100px; line-height: 1; letter-spacing: -2px; color: var(--brand-strong); }
h1 b, header p { color: var(--brand-accent); }
header p { margin-top: 14px; font-size: 34px; font-weight: 700; }
main { display: flex; align-items: center; gap: 56px; margin-top: 44px; }
.text { flex: 1; font-size: 28px; line-height: 1.5; color: var(--brand-muted); }
.text b { color: var(--brand-strong); }
.cars { width: 600px; padding: 24px 30px; border-radius: 22px; background: var(--surface); color: var(--ink); }
.car { display: grid; grid-template-columns: 1fr auto; gap: 8px 16px; margin-bottom: 18px; font-size: 25px; }
.car small { font-size: 19px; font-weight: 400; color: var(--muted); }
.bar { grid-column: 1 / -1; display: flex; height: 18px; border-radius: 9px; overflow: hidden; }
.legend { display: grid; grid-template-columns: repeat(3, auto); gap: 6px 18px; font-size: 18px; color: var(--muted); }
.legend i { display: inline-block; width: 13px; height: 13px; margin-right: 6px; border-radius: 4px; }
</style><header>${LOGO}<div><h1>Тачко<b>Метр</b></h1><p>Скільки авто коштує насправді, а не на ціннику</p></div></header>
<main><p class="text"><b>${versions}+ версій авто</b> з українського ринку. Пальне, страховка, ремонти й знецінення: <b>сума на місяць</b>.</p>
<div class="cars">${examples.map(carRow).join("")}<div class="legend">${legend.join("")}</div></div></main>`
});
await browser.close();
console.log(`${ICONS.length} icons and ${PREVIEW.file} → site/`);
