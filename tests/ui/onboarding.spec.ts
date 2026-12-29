// How a visit starts: every way in (plain visit, each kind of link, the installed app) and what the person sees first.
// The expected behaviour is written down in docs/ux.md, «Entry flows»; this file is its checklist.
// Fast: each scenario is one page load, no clicks beyond what the flow needs.
import type { Page } from "@playwright/test";
import { test, expect, openApp, starredIds, savedWith, pickCars, KEY } from "./helpers.ts";

const TOUR_DELAY = 800; // the hints would appear 350 ms after the cars load
const tour = (page: Page) => page.locator(".tour");
const tab = (page: Page, name: string) => expect(page.locator("#tab-" + name)).toHaveAttribute("aria-selected", "true");
const tourSeen = (page: Page) => page.evaluate((k) => localStorage.getItem(k + "-tour"), KEY);

test.describe("entry flows", () => {
  test("1. a new visitor on the plain address: «Каталог» and the welcome of the hints", async ({ page }) => {
    await openApp(page, { tour: true });
    await tab(page, "browse");
    await expect(page.locator(".tour #tourT")).toContainText("Вітаємо");
    await expect(page).toHaveURL(/\/#browse$/);
  });

  test("2. a returning visitor: the tab they left, no hints", async ({ page }) => {
    await page.addInitScript((k) => localStorage.setItem(k + "-tab", "compare"), KEY);
    await openApp(page);
    await tab(page, "compare");
    await page.waitForTimeout(TOUR_DELAY);
    await expect(tour(page)).toHaveCount(0);
  });

  test("3. someone who already compares cars never gets the hints, even without the mark", async ({ page }) => {
    await openApp(page, { tour: true, storage: savedWith(pickCars(1)) });
    await page.waitForTimeout(TOUR_DELAY);
    await expect(tour(page)).toHaveCount(0);
    expect(await tourSeen(page)).toBe("1");
  });

  for (const name of ["compare", "settings"]) {
    test(`4. a new visitor on #${name}: that tab, and the hints start there`, async ({ page }) => {
      await openApp(page, { tour: true, hash: "#" + name });
      await tab(page, name);
      await expect(tour(page)).toBeVisible();
    });
  }

  for (const [what, hash] of [
    ["a car link from the app (?s=car)", (id: string) => "?s=car#car=" + id],
    ["a car link from a model page or the ranking", (id: string) => "#car=" + id],
    ["an old «Моє авто» link (?s=my)", (id: string) => "?s=my#my=" + id + "~15"]
  ] as const) {
    test(`5. ${what}: the card first, the mark leaves the address, hints wait for the next visit`, async ({ page }) => {
      const [id] = pickCars(1);
      await openApp(page, { tour: true, hash: hash(id) });
      await expect(page.locator("#details")).toBeVisible();
      await page.waitForTimeout(TOUR_DELAY);
      await expect(tour(page)).toHaveCount(0);
      expect(new URL(page.url()).search).toBe("");
      expect(await tourSeen(page)).toBeNull();
      await page.keyboard.press("Escape");
      await expect(page.locator("#details")).toBeHidden();
      await tab(page, "browse");
      await expect(page).toHaveURL(/#browse$/);
      await page.reload();
      await expect(tour(page)).toBeVisible();
    });
  }

  test("6. a selection link (?s=share): exactly these cars in «Порівняння», no hints", async ({ page }) => {
    const ids = pickCars(2);
    await openApp(page, { tour: true, hash: "?s=share#compare=" + ids.join(",") });
    await tab(page, "compare");
    await expect(page).toHaveURL(/\/#compare$/);
    await expect.poll(async () => (await starredIds(page)).sort()).toEqual([...ids].sort());
    await page.waitForTimeout(TOUR_DELAY);
    await expect(tour(page)).toHaveCount(0);
  });

  test("7. a selection link replaces the own list, and «Повернути мій список» brings it back", async ({ page }) => {
    const [a, b, c] = pickCars(3);
    await openApp(page, { storage: savedWith([a, b]), hash: "#compare=" + c });
    await expect.poll(() => starredIds(page)).toEqual([c]);
    const back = page.locator("#ownBackBtn");
    await expect(back).toHaveText("Повернути мій список (2\u00A0авто)");
    await page.reload(); // stays offered until the shown list is changed
    await expect(back).toBeVisible();
    await back.click();
    await expect.poll(async () => (await starredIds(page)).sort()).toEqual([a, b].sort());
    await expect(page.locator("#ownBack")).toBeHidden();
  });

  test("7b. once the sent list is changed it is the visitor's own, and the offer goes", async ({ page }) => {
    const [a, b, c] = pickCars(3);
    await openApp(page, { unfold: true, storage: savedWith([a]), hash: "#compare=" + [b, c].join(",") });
    await expect(page.locator("#ownBack")).toBeVisible();
    await page.locator(`#starCmp [data-select="${b}"]`).first().click();
    await page.locator("#details .cmpb").click(); // «Прибрати з порівняння»
    await page.keyboard.press("Escape");
    await expect.poll(() => starredIds(page)).toEqual([c]);
    await expect(page.locator("#ownBack")).toBeHidden();
  });

  test("7c. a selection equal to the own list offers nothing", async ({ page }) => {
    const [a, b] = pickCars(2);
    await openApp(page, { unfold: true, storage: savedWith([a, b]), hash: "#compare=" + [b, a].join(",") });
    await expect(page.locator("#starCmp table.cmp")).toBeVisible();
    await expect(page.locator("#ownBack")).toBeHidden();
  });

  test("8. a link to «Як ми рахуємо»: that section first, no hints; Back leaves «Налаштування» at its own address", async ({
    page
  }) => {
    await openApp(page, { tour: true, hash: "#how-fuel" });
    await tab(page, "settings");
    await expect(page.locator("#how")).toHaveAttribute("open", "");
    await page.waitForTimeout(TOUR_DELAY);
    await expect(tour(page)).toHaveCount(0);
    await page.goBack();
    await expect(page.locator("#how")).not.toHaveAttribute("open", "");
    await expect(page).toHaveURL(/#settings$/);
  });

  for (const [what, hash] of [
    ["a car that is no longer in the catalog", "?s=car#car=nema-takoho-avto"],
    ["a selection of cars that are all gone", "#compare=nema-takoho,i-takoho"],
    ["an unknown address", "#shchos"]
  ]) {
    test(`9. a link to ${what}: «Каталог» at its own address, a newcomer gets the hints`, async ({ page }) => {
      await openApp(page, { tour: true, hash });
      await tab(page, "browse");
      await expect(page).toHaveURL(/\/#browse$/);
      await expect(tour(page)).toBeVisible();
    });
  }

  test("10. a link opened in a tab where the hints are showing closes them and shows the car", async ({ page }) => {
    const [id] = pickCars(1);
    await openApp(page, { tour: true });
    await expect(tour(page)).toBeVisible();
    await page.evaluate((id) => (location.hash = "car=" + id), id);
    await expect(page.locator("#details")).toBeVisible();
    await expect(tour(page)).toHaveCount(0);
  });

  test("11. the installed app opens like the site: the hints on first start, no install button", async ({ page }) => {
    await page.addInitScript(() => {
      const mm = window.matchMedia.bind(window);
      window.matchMedia = (q) =>
        /display-mode:\s*standalone/.test(q)
          ? ({
              matches: true,
              media: q,
              addEventListener() {},
              addListener() {}
            } as Partial<MediaQueryList> as MediaQueryList)
          : mm(q);
    });
    await openApp(page, { tour: true });
    await expect(tour(page)).toBeVisible();
    await expect(page.locator("[data-install]:visible")).toHaveCount(0);
  });

  test("12. the install offer is only a button: nothing pops up on its own, even after the hints", async ({ page }) => {
    await openApp(page, { tour: true });
    await page.locator('.tour [data-tour="skip"]').click();
    await page.waitForTimeout(500);
    await expect(page.locator("#installHint")).toBeHidden();
  });
});
