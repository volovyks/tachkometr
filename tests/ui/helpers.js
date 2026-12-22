// Shared by the UI checks: open the site, wait for the list, catch page errors.
"use strict";
const base = require("@playwright/test");

const KEY = "car-true-cost-v4"; // localStorage key (js/main.js: KEY)

// Every check fails if the page had a JavaScript error.
// External addresses (fonts, the visit counter, AUTO.RIA) are blocked: checks do not depend on the network and count nothing in the stats.
const test = base.test.extend({
  pageErrors: [async ({}, use) => { await use([]); }, { scope: "test" }],
  page: async ({ page, pageErrors }, use) => {
    page.on("pageerror", (e) => pageErrors.push(e.message));
    await page.route(/^https?:\/\/(?!localhost[:/]|127\.0\.0\.1[:/])/, (r) => r.abort());
    await use(page);
    base.expect(pageErrors, "JavaScript errors on the page").toEqual([]);
  },
});
const { expect } = base;

// Cars for the comparison checks: old short ids that the site still supports for old saves.
// If one is no longer in cars.csv, the next one from the spare list is used.
const PREFERRED_CARS = ["octavia", "corolla-h", "tesla3", "logan", "leaf", "model-y", "outlander-phev", "ioniq5-22"];
let idSet = null;
function pickCars(n) {
  if (!idSet) {
    const fs = require("fs"), path = require("path");
    const col = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "site", "cars.min.json"), "utf8")).cols.id;
    idSet = new Set(col.s || col.d);
  }
  const ids = PREFERRED_CARS.filter((id) => idSet.has(id)).slice(0, n);
  if (ids.length < n) throw new Error("tests/ui/helpers.js: cars.min.json lacks cars from PREFERRED_CARS, add other ids");
  return ids;
}

const isPhone = (page) => page.viewportSize().width < 900;

/**
 * Opens the site and waits until the list of models appears.
 * tour: false (default): the first-visit tips are already "seen"; true: as for a new visitor.
 * storage: an object put into localStorage under KEY before loading (saved cars and settings).
 * unfold: true opens all the folded sections of the comparison (profile, money over the years, details), as if the visitor had opened them.
 */
async function openApp(page, { hash = "", tour = false, storage = null, wait = "list", unfold = false } = {}) {
  await page.addInitScript(({ KEY, tour, storage, unfold }) => {
    if (sessionStorage.getItem("__tm_init")) return; // first load only: after that the page lives on its own saved state
    sessionStorage.setItem("__tm_init", "1");
    if (!tour) localStorage.setItem(KEY + "-tour", "1");
    if (storage) localStorage.setItem(KEY, JSON.stringify(storage));
    if (unfold) localStorage.setItem(KEY + "-fold", "{}");
  }, { KEY, tour, storage, unfold });
  await page.goto("/" + hash);
  // car table loaded: boot() in js/main.js writes the catalog summary into #coverage
  if (wait === "list") await expect(page.locator("#coverage")).toContainText("У каталозі", { timeout: 20_000 });
}

/** Saved state with chosen cars (format 13, as save() in js/main.js writes it). */
function savedWith(ids, extra = {}) {
  return { fmt: 13, shared: {}, filter: {}, cars: ids.map((id) => ({ id, star: true })), ...extra };
}

/** What is saved in localStorage under the site's key right now. */
async function saved(page) {
  return page.evaluate((KEY) => JSON.parse(localStorage.getItem(KEY) || "null"), KEY);
}

/** Ids of the cars in the comparison now (from the saved state). */
async function starredIds(page) {
  const s = await saved(page);
  return s ? s.cars.filter((c) => c.star).map((c) => c.id) : [];
}

/** Number from text like "$4 144" or "18 790 ₴". */
function money(text) {
  return Number(String(text).replace(/[^\d,.-]/g, "").replace(",", "."));
}

/** Opens the card of the first model in the list (or the one containing text). */
async function openCard(page, text) {
  const row = text ? page.locator("#carList li.mrow .row", { hasText: text }).first() : page.locator("#carList li.mrow .row").first();
  await row.click();
  const dlg = page.locator("#details");
  await expect(dlg).toBeVisible();
  return dlg;
}

/** Opens the filter panel on a phone; on a computer it is always visible. */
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

/** The page is no wider than the window: no horizontal scrolling. */
async function expectNoSideScroll(page) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over, "the page is wider than the screen by " + over + " px").toBeLessThanOrEqual(1);
}

module.exports = { test, pickCars, expect, KEY, isPhone, openApp, savedWith, saved, starredIds, money, openCard, showFilters, hideFilters, goTab, expectNoSideScroll };
