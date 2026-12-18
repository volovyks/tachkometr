// Підказки для першого візиту: вітання, чотири кроки, «Пропустити», показ лише раз, «Показати підказки» в налаштуваннях.
"use strict";
const { test, expect, openApp, goTab, starredIds, savedWith, pickCars, KEY } = require("./helpers");

const tour = (page) => page.locator(".tour");
const next = (page) => page.locator('.tour [data-tour="next"]');

async function walk(page) {
  await expect(tour(page)).toBeVisible();
  await expect(page.locator(".tour #tourT")).toContainText("Вітаємо");
  await next(page).click();
  const titles = [];
  for (let i = 1; i <= 4; i++) {
    await expect(page.locator(".tour .tour-k")).toContainText(`КРОК ${i} ІЗ 4`);
    // підказка стоїть у межах екрана
    const tip = page.locator(".tour .tour-tip");
    await expect(tip).toBeVisible();
    await expect(tip).toBeInViewport({ ratio: 0.9 });
    titles.push(await page.locator(".tour #tourT").textContent());
    if (i === 2) await expect(page.locator("#details")).toBeVisible(); // крок у картці моделі
    await next(page).click();
  }
  return titles;
}

test.describe("підказки для першого візиту", () => {
  test("новий відвідувач проходить усі кроки й опиняється в порівнянні з двома прикладами", async ({ page }) => {
    await openApp(page, { tour: true });
    const titles = await walk(page);
    expect(titles).toEqual(["Знайдіть модель", "Додайте до порівняння", "Порівняйте", "Підлаштуйте під себе"]);
    await expect(tour(page)).toHaveCount(0);
    await expect(page.locator("#details")).toBeHidden();
    await expect(page.locator("#tab-compare")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#tabCount")).toHaveText("2");
    await expect.poll(() => starredIds(page)).toHaveLength(2);
  });

  test("«Пропустити» прибирає підказки й приклади, і вдруге вони не з’являються", async ({ page }) => {
    await openApp(page, { tour: true });
    await expect(tour(page)).toBeVisible();
    await next(page).click();
    await next(page).click(); // крок 2: приклади додаються
    await expect(page.locator(".tour .tour-k")).toContainText("КРОК 2 ІЗ 4");
    await page.locator('.tour [data-tour="skip"]').click();
    await expect(tour(page)).toHaveCount(0);
    await expect(page.locator("#tab-browse")).toHaveAttribute("aria-selected", "true");
    await expect.poll(() => starredIds(page)).toEqual([]);
    expect(await page.evaluate((k) => localStorage.getItem(k + "-tour"), KEY)).toBe("1");
    await page.reload();
    await expect(page.locator("#coverage")).toContainText("У каталозі");
    await page.waitForTimeout(800);
    await expect(tour(page)).toHaveCount(0);
  });

  test("клавіші: → далі, ← назад, Esc закриває", async ({ page, isMobile }) => {
    test.skip(isMobile, "клавіатура — лише на комп’ютері");
    await openApp(page, { tour: true });
    await expect(tour(page)).toBeVisible();
    await expect(next(page)).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator(".tour .tour-k")).toContainText("КРОК 1 ІЗ 4");
    await page.keyboard.press("ArrowRight");
    await expect(page.locator(".tour .tour-k")).toContainText("КРОК 2 ІЗ 4");
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator(".tour .tour-k")).toContainText("КРОК 1 ІЗ 4");
    await page.keyboard.press("Escape");
    await expect(tour(page)).toHaveCount(0);
  });

  test("хто вже має авто в порівнянні, підказок не бачить", async ({ page }) => {
    await openApp(page, { tour: true, storage: savedWith(pickCars(1)) });
    await page.waitForTimeout(800);
    await expect(tour(page)).toHaveCount(0);
  });

  test("«Показати підказки» в налаштуваннях запускає їх знову", async ({ page }) => {
    await openApp(page, { hash: "#settings" });
    await page.locator("#tourAgain").click();
    await expect(tour(page)).toBeVisible();
    await expect(page.locator(".tour #tourT")).toContainText("Вітаємо");
    await page.locator('.tour [data-tour="skip"]').click();
    await expect(tour(page)).toHaveCount(0);
  });
});
