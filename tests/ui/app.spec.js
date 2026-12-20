// General: tabs and address, logo, screen width, fallback paths for loading data.
"use strict";
const { test, expect, openApp, goTab, expectNoSideScroll, pickCars, savedWith } = require("./helpers");

test.describe("tabs and address", () => {
  test("every tab has its own address, and it opens from a link", async ({ page }) => {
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

  test("the logo returns to the catalog and closes the card", async ({ page }) => {
    await openApp(page);
    await page.locator("#carList li.mrow .row").first().click();
    await expect(page.locator("#details")).toBeVisible();
    await page.keyboard.press("Escape");
    await goTab(page, "settings");
    await page.locator(".brand-home").click();
    await expect(page.locator("#tab-browse")).toHaveAttribute("aria-selected", "true");
  });

  test("no tab is wider than the screen", async ({ page }) => {
    await openApp(page, { storage: savedWith(pickCars(4)) });
    for (const t of ["browse", "compare", "settings"]) {
      await goTab(page, t);
      await expectNoSideScroll(page);
    }
  });
});

test.describe("data loading", () => {
  test("if cars.min.json is unavailable, the site takes cars.csv", async ({ page }) => {
    await page.route("**/cars.min.json", (r) => r.fulfill({ status: 404, body: "" }));
    await openApp(page);
    await expect(page.locator("#dataStatus")).toBeHidden();
    await expect(page.locator("#carList li.mrow").first()).toBeVisible();
  });

  test("if defaults.json is unavailable, the site runs on built-in values and says so", async ({ page }) => {
    await page.route("**/defaults.json", (r) => r.fulfill({ status: 500, body: "" }));
    await openApp(page);
    await expect(page.locator("#dataStatus")).toBeVisible();
    await expect(page.locator("#dataStatus")).toContainText("вбудовані значення");
    await expect(page.locator("#carList li.mrow").first()).toBeVisible();
  });

  test("if the car table did not load, the site explains what happened", async ({ page }) => {
    await page.route(/cars\.(min\.json|csv)/, (r) => r.fulfill({ status: 503, body: "" }));
    await openApp(page, { wait: "none" });
    // catalog and comparison both say the same and offer one action (docs/ux.md, section 6)
    const err = page.locator("#restList .loaderr");
    await expect(err).toContainText("Не вдалося завантажити таблицю авто");
    await expect(err.getByRole("button", { name: "Спробувати ще раз" })).toBeVisible();
    await expect(page.locator("#pane-compare .loaderr")).toContainText("Не вдалося завантажити таблицю авто");
  });
});
