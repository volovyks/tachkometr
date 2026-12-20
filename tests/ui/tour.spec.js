// First-visit tips: welcome, four steps, "Пропустити", shown only once, "Показати підказки" in settings.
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
    // the tip stays within the screen
    const tip = page.locator(".tour .tour-tip");
    await expect(tip).toBeVisible();
    await expect(tip).toBeInViewport({ ratio: 0.9 });
    titles.push(await page.locator(".tour #tourT").textContent());
    if (i === 2) await expect(page.locator("#details")).toBeVisible(); // the step inside the model card
    await next(page).click();
  }
  return titles;
}

test.describe("first-visit hints", () => {
  test("a new visitor goes through all steps and ends up in the comparison with two examples", async ({ page }) => {
    await openApp(page, { tour: true });
    const titles = await walk(page);
    expect(titles).toEqual(["Знайдіть модель", "Додайте до порівняння", "Порівняйте", "Підлаштуйте під себе"]);
    await expect(tour(page)).toHaveCount(0);
    await expect(page.locator("#details")).toBeHidden();
    await expect(page.locator("#tab-compare")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#tabCount")).toHaveText("2");
    await expect.poll(() => starredIds(page)).toHaveLength(2);
  });

  test("«Пропустити» removes the hints and examples, and they do not appear again", async ({ page }) => {
    await openApp(page, { tour: true });
    await expect(tour(page)).toBeVisible();
    await next(page).click();
    await next(page).click(); // step 2: the examples are added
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

  test("keys: → next, ← back, Esc closes", async ({ page, isMobile }) => {
    test.skip(isMobile, "keyboard is desktop only");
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

  test("someone who already has cars in the comparison does not see the hints", async ({ page }) => {
    await openApp(page, { tour: true, storage: savedWith(pickCars(1)) });
    await page.waitForTimeout(800);
    await expect(tour(page)).toHaveCount(0);
  });

  // a link shows what was sent first: a car someone sent, a part of «Як ми рахуємо» from a model page or the ranking
  for (const [what, hash] of [
    ["a friend's old \"My car\"", () => "?s=my#my=" + pickCars(1)[0] + "~15"],
    ["«Як ми рахуємо» from a link", () => "#how-what"],
  ]) {
    test(`a newcomer from a link to ${what} sees it first, not the tour`, async ({ page }) => {
      await openApp(page, { tour: true, hash: hash() });
      await page.waitForTimeout(1000); // the tour would start 350 ms after the cars load
      await expect(tour(page)).toHaveCount(0);
    });
  }

  test("«Показати підказки» in settings starts them again", async ({ page }) => {
    await openApp(page, { hash: "#settings" });
    await page.locator("#tourAgain").click();
    await expect(tour(page)).toBeVisible();
    await expect(page.locator(".tour #tourT")).toContainText("Вітаємо");
    await page.locator('.tour [data-tour="skip"]').click();
    await expect(tour(page)).toHaveCount(0);
  });
});
