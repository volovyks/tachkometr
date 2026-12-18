// Спільне для перевірок інтерфейсу: відкрити сайт, дочекатися списку, ловити помилки сторінки.
"use strict";
const base = require("@playwright/test");

const KEY = "car-true-cost-v4"; // ключ збереження в localStorage (index.html: KEY)

// Кожна перевірка падає, якщо на сторінці була помилка JavaScript.
// Зовнішні адреси (шрифти, лічильник відвідувань, AUTO.RIA) блокуються: перевірки не залежать від мережі й нічого не рахують у статистиці.
const test = base.test.extend({
  pageErrors: [async ({}, use) => { await use([]); }, { scope: "test" }],
  page: async ({ page, pageErrors }, use) => {
    page.on("pageerror", (e) => pageErrors.push(e.message));
    await page.route(/^https?:\/\/(?!localhost[:/]|127\.0\.0\.1[:/])/, (r) => r.abort());
    await use(page);
    base.expect(pageErrors, "помилки JavaScript на сторінці").toEqual([]);
  },
});
const { expect } = base;

// Авто для перевірок порівняння: старі короткі id, які сайт підтримує й для старих збережень.
// Якщо котрогось уже немає в cars.csv, береться наступне з запасного списку.
const PREFERRED_CARS = ["octavia", "corolla-h", "tesla3", "logan", "leaf", "model-y", "outlander-phev", "ioniq5-22"];
let idSet = null;
function pickCars(n) {
  if (!idSet) {
    const fs = require("fs"), path = require("path");
    const col = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "cars.min.json"), "utf8")).cols.id;
    idSet = new Set(col.s || col.d);
  }
  const ids = PREFERRED_CARS.filter((id) => idSet.has(id)).slice(0, n);
  if (ids.length < n) throw new Error("tests/ui/helpers.js: у cars.min.json забракло авто з PREFERRED_CARS, допишіть інші id");
  return ids;
}

const isPhone = (page) => page.viewportSize().width < 900;

/**
 * Відкриває сайт і чекає, доки з’явиться список моделей.
 * tour: false (типово) — підказки для першого візиту вже «бачені»; true — як для нового відвідувача.
 * storage: об’єкт, що кладеться в localStorage під KEY до завантаження (збережені авто й налаштування).
 */
async function openApp(page, { hash = "", tour = false, storage = null, wait = "list" } = {}) {
  await page.addInitScript(({ KEY, tour, storage }) => {
    if (sessionStorage.getItem("__tm_init")) return; // лише перше завантаження: далі сторінка живе своїм збереженням
    sessionStorage.setItem("__tm_init", "1");
    if (!tour) localStorage.setItem(KEY + "-tour", "1");
    if (storage) localStorage.setItem(KEY, JSON.stringify(storage));
  }, { KEY, tour, storage });
  await page.goto("/" + hash);
  // таблиця авто завантажена: boot() у index.html пише підсумок каталогу в #coverage
  if (wait === "list") await expect(page.locator("#coverage")).toContainText("У каталозі", { timeout: 20_000 });
}

/** Збережений стан з обраними авто (формат 13, як пише save() в index.html). */
function savedWith(ids, extra = {}) {
  return { fmt: 13, shared: {}, filter: {}, cars: ids.map((id) => ({ id, star: true })), ...extra };
}

/** Що зараз збережено в localStorage під ключем сайту. */
async function saved(page) {
  return page.evaluate((KEY) => JSON.parse(localStorage.getItem(KEY) || "null"), KEY);
}

/** Id авто, які зараз у порівнянні (за збереженням). */
async function starredIds(page) {
  const s = await saved(page);
  return s ? s.cars.filter((c) => c.star).map((c) => c.id) : [];
}

/** Число з тексту на кшталт «$4 144» або «18 790 ₴». */
function money(text) {
  return Number(String(text).replace(/[^\d,.-]/g, "").replace(",", "."));
}

/** Відкриває картку першої моделі зі списку (або тієї, що містить text). */
async function openCard(page, text) {
  const row = text ? page.locator("#carList li.mrow .row", { hasText: text }).first() : page.locator("#carList li.mrow .row").first();
  await row.click();
  const dlg = page.locator("#details");
  await expect(dlg).toBeVisible();
  return dlg;
}

/** Відкриває панель фільтрів на телефоні; на комп’ютері вона завжди видна. */
async function showFilters(page) {
  if (isPhone(page)) {
    await page.locator("#fbtn").click();
    await expect(page.locator("#filters")).toBeVisible();
  }
}
async function hideFilters(page) {
  if (isPhone(page)) {
    await page.locator("#fdone").click();
    await expect(page.locator("#filters")).toBeHidden();
  }
}

async function goTab(page, name) {
  await page.locator("#tab-" + name).click();
  await expect(page.locator("#pane-" + name)).toBeVisible();
}

/** Ширина сторінки не більша за вікно: немає горизонтальної прокрутки. */
async function expectNoSideScroll(page) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over, "сторінка ширша за екран на " + over + " px").toBeLessThanOrEqual(1);
}

module.exports = { test, pickCars, expect, KEY, isPhone, openApp, savedWith, saved, starredIds, money, openCard, showFilters, hideFilters, goTab, expectNoSideScroll };
