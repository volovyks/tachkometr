// General: tabs and address, logo, screen width, fallback paths for loading data.
"use strict";
const { test, expect, openApp, goTab, expectNoSideScroll, pickCars, savedWith } = require("./helpers");

test.describe("вкладки й адреса", () => {
  test("кожна вкладка має свою адресу, і вона відкривається з посилання", async ({ page }) => {
    await openApp(page);
    for (const t of ["compare", "settings", "browse"]) {
      await goTab(page, t);
      await expect(page).toHaveURL(new RegExp("#" + t + "$"));
      await expect(page.locator("#tab-" + t)).toHaveAttribute("aria-selected", "true");
    }
    await page.goto("/#settings");
    await expect(page.locator("#pane-settings")).toBeVisible();
    await expect(page.locator("#pane-browse")).toBeHidden();
  });

  test("логотип повертає до каталогу й закриває картку", async ({ page }) => {
    await openApp(page);
    await page.locator("#carList li.mrow .row").first().click();
    await expect(page.locator("#details")).toBeVisible();
    await page.keyboard.press("Escape");
    await goTab(page, "settings");
    await page.locator(".brand-home").click();
    await expect(page.locator("#tab-browse")).toHaveAttribute("aria-selected", "true");
  });

  test("жодна вкладка не ширша за екран", async ({ page }) => {
    await openApp(page, { storage: savedWith(pickCars(4)) });
    for (const t of ["browse", "compare", "settings"]) {
      await goTab(page, t);
      await expectNoSideScroll(page);
    }
  });
});

test.describe("завантаження даних", () => {
  test("якщо cars.min.json недоступний, сайт бере cars.csv", async ({ page }) => {
    await page.route("**/cars.min.json", (r) => r.fulfill({ status: 404, body: "" }));
    await openApp(page);
    await expect(page.locator("#dataStatus")).toBeHidden();
    await expect(page.locator("#carList li.mrow").first()).toBeVisible();
  });

  test("якщо defaults.json недоступний, сайт працює на вбудованих значеннях і каже про це", async ({ page }) => {
    await page.route("**/defaults.json", (r) => r.fulfill({ status: 500, body: "" }));
    await openApp(page);
    await expect(page.locator("#dataStatus")).toBeVisible();
    await expect(page.locator("#dataStatus")).toContainText("вбудовані значення");
    await expect(page.locator("#carList li.mrow").first()).toBeVisible();
  });

  test("якщо таблиця авто не завантажилась, сайт пояснює, що сталося", async ({ page }) => {
    await page.route(/cars\.(min\.json|csv)/, (r) => r.fulfill({ status: 503, body: "" }));
    await openApp(page, { wait: "none" });
    // catalog and comparison both say the same and offer one action (docs/ux.md, section 6)
    const err = page.locator("#restList .loaderr");
    await expect(err).toContainText("Не вдалося завантажити таблицю авто");
    await expect(err.getByRole("button", { name: "Спробувати ще раз" })).toBeVisible();
    await expect(page.locator("#pane-compare .loaderr")).toContainText("Не вдалося завантажити таблицю авто");
  });
});
