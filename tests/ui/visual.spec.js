// Знімки екрана головних станів сайту на телефоні й комп’ютері.
// Дані заморожені (tests/ui/fixtures), тож знімок змінюється лише тоді, коли змінився вигляд.
// Запуск і оновлення — лише в Docker-образі Playwright (шрифти мають збігатися з CI): npm run test:visual / test:visual:update.
"use strict";
const path = require("path");
const { test, expect, openApp, savedWith, isPhone, showFilters } = require("./helpers");

const FIX = path.join(__dirname, "fixtures");
const CARS = ["octavia", "corolla-h", "tesla3"];

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-18T12:00:00+02:00"));
  await page.route("**/cars.min.json", (r) => r.fulfill({ status: 404, body: "" }));
  await page.route("**/cars.csv", (r) => r.fulfill({ path: path.join(FIX, "cars.csv"), contentType: "text/csv; charset=utf-8" }));
  await page.route("**/defaults.json", (r) => r.fulfill({ path: path.join(FIX, "defaults.json"), contentType: "application/json" }));
});

// стрілка в логотипі хитається після кожної зміни: чекаємо, доки вона стане
async function settle(page) {
  await page.evaluate(() => document.fonts && document.fonts.ready);
  await page.waitForTimeout(700);
}
const shot = (page, name, opts = {}) => expect(page).toHaveScreenshot(name + ".png", { fullPage: false, ...opts });

test("каталог: перший екран", async ({ page }) => {
  await openApp(page);
  await settle(page);
  await shot(page, "catalog");
});

test("каталог: фільтри", async ({ page }) => {
  await openApp(page);
  await showFilters(page);
  await page.locator('#fuelFilter button[data-v="ev"]').click();
  await settle(page);
  await shot(page, "filters");
});

test("картка моделі", async ({ page }) => {
  await openApp(page, { hash: "#car=octavia" });
  await expect(page.locator("#details")).toBeVisible();
  await settle(page);
  await shot(page, "card");
});

test("порівняння трьох авто", async ({ page }) => {
  await openApp(page, { storage: savedWith(CARS), hash: "#compare" });
  await settle(page);
  await shot(page, "compare");
  await page.locator("#starPanel").scrollIntoViewIfNeeded();
  await settle(page);
  await shot(page, "compare-table");
});

test("порожнє порівняння", async ({ page }) => {
  await openApp(page, { hash: "#compare" });
  await settle(page);
  await shot(page, "compare-empty");
});

test("налаштування", async ({ page }) => {
  await openApp(page, { hash: "#settings" });
  await settle(page);
  await shot(page, "settings");
});

test("підказки: вітання й крок у картці", async ({ page }) => {
  await openApp(page, { tour: true });
  await expect(page.locator(".tour")).toBeVisible();
  await settle(page);
  await shot(page, "tour-welcome");
  await page.locator('.tour [data-tour="next"]').click();
  await page.locator('.tour [data-tour="next"]').click();
  await expect(page.locator(".tour .tour-k")).toContainText("КРОК 2");
  await page.waitForTimeout(1500); // приклади додаються через секунду
  await settle(page);
  await shot(page, "tour-card");
});
