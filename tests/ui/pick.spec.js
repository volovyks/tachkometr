// «Що взяти за мої гроші»: budget, mileage and needs give the five models cheapest to own.
"use strict";
const { test, expect, openApp, money, starredIds, saved, expectNoSideScroll } = require("./helpers");

const items = (page) => page.locator("#pkList li");
// on a phone the panel starts folded to its title
async function openPick(page) {
  if (!(await page.locator("#pick").evaluate((d) => d.open))) await page.locator("#pick > summary").click();
  await expect(page.locator("#pkBudget")).toBeVisible();
}

test.describe("що взяти за мої гроші", () => {
  test("показує до п’яти моделей у межах бюджету, найдешевші у володінні першими", async ({ page }) => {
    await openApp(page);
    await openPick(page);
    await page.locator("#pkBudget").fill("15000");
    await expect(items(page).first()).toBeVisible();
    const n = await items(page).count();
    expect(n).toBeGreaterThan(0);
    expect(n).toBeLessThanOrEqual(5);
    const totals = [];
    for (const p of await page.locator("#pkList .price").allTextContents()) totals.push(money(p));
    expect([...totals].sort((a, b) => a - b)).toEqual(totals);
    for (const m of await page.locator("#pkList .meta").allTextContents()) {
      const buy = money(m.split(",").pop());
      expect(buy).toBeLessThanOrEqual(15000);
      expect(buy).toBeGreaterThanOrEqual(7500);
    }
    await expect(page.locator("#pkNote")).toContainText("Показати й дешевші");
    await expectNoSideScroll(page);
  });

  test("«Нема де заряджати» прибирає електро й плагін-гібриди, вибір зберігається", async ({ page }) => {
    await openApp(page);
    await openPick(page);
    await page.locator("[data-pkneed=family]").click();
    await page.locator("#pkNoEv").check();
    await expect(page.locator("[data-pkneed=family]")).toHaveAttribute("aria-pressed", "true");
    for (const m of await page.locator("#pkList .meta").allTextContents()) expect(m).not.toMatch(/Електро|Плагін-гібрид/);
    await expect.poll(async () => ((await saved(page)) || {}).pick).toMatchObject({ need: "family", noEv: true });
  });

  test("пробіг у панелі — той самий, що в налаштуваннях", async ({ page }) => {
    await openApp(page);
    await openPick(page);
    await page.locator("[data-pkkm='30000']").click();
    await expect(page.locator("[data-pkkm='30000']")).toHaveAttribute("aria-pressed", "true");
    await expect.poll(async () => (((await saved(page)) || {}).shared || {}).km).toBe(30000);
  });

  test("«Порівняти ці 5» додає їх до порівняння й відкриває його", async ({ page }) => {
    await openApp(page);
    await openPick(page);
    const n = await items(page).count();
    await page.locator("#pkStar").click();
    await expect(page.locator("#tab-compare")).toHaveAttribute("aria-selected", "true");
    await expect.poll(async () => (await starredIds(page)).length).toBeGreaterThanOrEqual(n);
  });

  test("на телефоні панель згорнута до заголовка, а на комп’ютері відкрита; відкриту запам’ятовує", async ({ page }) => {
    await openApp(page);
    const phone = await page.evaluate(() => !matchMedia("(min-width:700px)").matches);
    await expect(page.locator("#pick")).toHaveJSProperty("open", !phone);
    if (phone) {
      await page.locator("#pick > summary").click();
      await expect.poll(async () => (((await saved(page)) || {}).pick || {}).open).toBe(true);
      await page.reload();
      await page.locator("#tab-browse").click();
      await expect(page.locator("#pick")).toHaveJSProperty("open", true);
    }
  });
});
