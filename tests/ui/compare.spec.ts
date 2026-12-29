// Comparison: empty state, cars from the catalog, table, years and mileage, removing, keeping between visits.
import type { Page } from "@playwright/test";
import {
  test,
  expect,
  openApp,
  openCard,
  goTab,
  savedWith,
  starredIds,
  money,
  pickCars,
  expectNoSideScroll,
  isPhone
} from "./helpers.ts";

const cmpCols = (page: Page) => page.locator("#starCmp table.cmp thead th:not(:first-child)");
/** Values of a comparison table row by its label (first column). */
const cmpRow = (page: Page, label: string | RegExp) =>
  page
    .locator("#starCmp table.cmp tbody tr")
    .filter({ has: page.locator("td:first-child", { hasText: label }) })
    .first();
async function yearlyCosts(page: Page) {
  return (
    await cmpRow(page, /^Вартість на (рік|місяць)$/)
      .locator("td:not(:first-child)")
      .allTextContents()
  ).map(money);
}

test.describe("comparison", () => {
  test("an empty comparison says what to do and leads to the catalog", async ({ page }) => {
    await openApp(page);
    await goTab(page, "compare");
    await expect(page.locator("#cmpEmpty")).toBeVisible();
    await expect(page.locator("#tabCount")).toBeHidden();
    await page.locator('#cmpEmpty [data-goto="browse"]').click();
    await expect(page.locator("#tab-browse")).toHaveAttribute("aria-selected", "true");
  });

  test("cars added from the catalog stand side by side in the table", async ({ page }) => {
    await openApp(page);
    const ids = [];
    for (const nth of [0, 1]) {
      await page.locator("#carList li.mrow .row").nth(nth).click();
      await expect(page.locator("#details")).toBeVisible();
      const b = page.locator("#details .cmpb");
      ids.push(await b.getAttribute("data-star"));
      await b.click();
      await expect(page.locator("#details")).toBeHidden();
    }
    await expect(page.locator("#tabCount")).toHaveText("2");
    await goTab(page, "compare");
    await expect(page.locator("#cmpEmpty")).toBeHidden();
    await expect(cmpCols(page)).toHaveCount(2);
    const costs = await yearlyCosts(page);
    expect(costs.every((v) => v > 0)).toBe(true);
    // the cheapest in a row is highlighted
    await expect(cmpRow(page, /^Вартість на місяць$/).locator("td.best")).toHaveCount(1);
    await expect.poll(async () => (await starredIds(page)).sort()).toEqual(ids.sort());
    await expectNoSideScroll(page);
  });

  test("the ranking shows all picked cars from the cheapest", async ({ page }) => {
    await openApp(page, { storage: savedWith(pickCars(3)), hash: "#compare" });
    await expect(page.locator("#tab-compare")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#tabCount")).toHaveText("3");
    await expect(cmpCols(page)).toHaveCount(3);
    const costs = await yearlyCosts(page);
    expect(costs).toEqual([...costs].sort((a, b) => a - b));
  });

  test("years of ownership and mileage recalculate the cost", async ({ page }) => {
    await openApp(page, { storage: savedWith(pickCars(2)), hash: "#compare" });
    const c0 = await yearlyCosts(page);
    await page.locator('#cmpBar button[data-setting="km"][data-value="30000"]').click();
    await expect(page.locator('#cmpBar button[data-setting="km"][data-value="30000"]')).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await expect.poll(async () => (await yearlyCosts(page))[0]).toBeGreaterThan(c0[0]);
    const c1 = await yearlyCosts(page);
    await page.locator('#cmpBar button[data-setting="years"][data-value="10"]').click();
    await expect.poll(async () => (await yearlyCosts(page)).join()).not.toBe(c1.join());
    // the same buttons in settings show the same choice
    await goTab(page, "settings");
    await expect(page.locator('#pane-settings button[data-setting="km"][data-value="30000"]')).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await expect(page.locator('#pane-settings button[data-setting="years"][data-value="10"]')).toHaveAttribute(
      "aria-pressed",
      "true"
    );
  });

  test("own mileage shows as one more pressed button, gone for the usual ones", async ({ page }) => {
    await openApp(page, { storage: savedWith(pickCars(1), { shared: { km: 12500 } }), hash: "#compare" });
    const own = page.locator("#kmOwn");
    await expect(own).toHaveText("12,5");
    await expect(page.locator('#cmpBar button[data-setting="km"][aria-pressed="true"]')).toHaveCount(0);
    await expectNoSideScroll(page);
    await page.locator('#cmpBar button[data-setting="km"][data-value="50000"]').click();
    await expect(own).toBeHidden();
  });

  test("by default hryvnia per month; «На рік» and dollar from settings apply in the comparison too", async ({
    page
  }) => {
    await openApp(page, { unfold: true, storage: savedWith(pickCars(2)), hash: "#compare" });
    await expect(
      cmpRow(page, /^Вартість на місяць$/)
        .locator("td")
        .nth(1)
    ).toContainText("грн");
    const m = await yearlyCosts(page);
    await goTab(page, "settings");
    await page.locator('#perSeg [data-period="year"]').click();
    await goTab(page, "compare");
    await expect(cmpRow(page, /^Вартість на рік$/)).toBeVisible();
    const year = await yearlyCosts(page);
    expect(Math.abs(m[0] * 12 - year[0])).toBeLessThanOrEqual(12);
    await goTab(page, "settings");
    await page.locator('#curSeg [data-currency="USD"]').click();
    await goTab(page, "compare");
    await expect(
      cmpRow(page, /^Вартість на/)
        .locator("td")
        .nth(1)
    ).toContainText("$");
  });

  test("pressing a name in the table opens that car's card", async ({ page }) => {
    const [a] = pickCars(2);
    await openApp(page, { unfold: true, storage: savedWith(pickCars(2)), hash: "#compare" });
    await page.locator(`#starCmp [data-select="${a}"]`).click();
    await expect(page.locator("#details")).toBeVisible();
    await expect(page.locator("#details .cmpb")).toHaveAttribute("data-star", a);
  });

  test("✕ in the ranking removes the car and does not open its card", async ({ page }) => {
    const [a, b] = pickCars(2);
    await openApp(page, { storage: savedWith([a, b]), hash: "#compare" });
    await page.locator(`#rank .rmx[data-star="${a}"]`).click();
    await expect(page.locator("#rank .rrow")).toHaveCount(1);
    await expect(page.locator("#details")).toBeHidden();
    await expect.poll(() => starredIds(page)).toEqual([b]);
    await expectNoSideScroll(page);
  });

  test("a car removed from its card disappears from the comparison", async ({ page }) => {
    const [a, b] = pickCars(2);
    await openApp(page, { unfold: true, storage: savedWith([a, b]), hash: "#compare" });
    await page.locator(`#starCmp [data-select="${a}"]`).click();
    await page.locator("#details .cmpb").click();
    await expect(page.locator("#details .cmpb")).toHaveAttribute("aria-pressed", "false");
    await page.locator("#details [data-dt-close]:visible").first().click();
    await expect(cmpCols(page)).toHaveCount(1);
    await expect(page.locator("#tabCount")).toHaveText("1");
    await expect.poll(() => starredIds(page)).toEqual([b]);
  });

  test("Back returns to the previous tab", async ({ page }) => {
    await openApp(page, { hash: "#browse" });
    await page.locator("#tab-compare").click();
    await page.locator("#tab-settings").click();
    await page.goBack();
    await expect(page.locator("#tab-compare")).toHaveAttribute("aria-selected", "true");
    await page.goBack();
    await expect(page.locator("#tab-browse")).toHaveAttribute("aria-selected", "true");
  });

  test("picked cars and the tab survive a reload", async ({ page }) => {
    await openApp(page, { storage: savedWith(pickCars(2)) });
    await goTab(page, "compare");
    await page.reload();
    await expect(page.locator("#tab-compare")).toHaveAttribute("aria-selected", "true");
    await expect(cmpCols(page)).toHaveCount(2);
  });
});

test("years and mileage are one row each, all buttons fit the screen", async ({ page }) => {
  await openApp(page, { hash: "#compare", storage: savedWith(pickCars(3)) });
  const w = page.viewportSize()!.width;
  for (const sel of ['[data-setting="years"][data-value="10"]', '[data-setting="km"][data-value="30000"]']) {
    const b = (await page.locator("#cmpBar " + sel).boundingBox())!;
    expect(b.x + b.width, sel + " within the screen").toBeLessThanOrEqual(w);
  }
  const lbl = (await page.locator("#cmpBar .cbg").first().locator(".cbl").boundingBox())!;
  const seg = (await page.locator("#cmpBar .cbg").first().locator(".segs").boundingBox())!;
  expect(Math.abs(lbl.y + lbl.height / 2 - (seg.y + seg.height / 2)), "label next to the buttons").toBeLessThan(12);
  // no picture link on a phone: «Поділитися» already sends the picture
  if (isPhone(page)) await expect(page.locator("#cmpVerdict")).toBeHidden();
});

test("the number stands in the middle of its button, the pressed one stays inside the track", async ({ page }) => {
  await openApp(page, { hash: "#compare", storage: savedWith(pickCars(2)) });
  await page.locator('#cmpBar [data-setting="years"][data-value="10"]').click();
  await expect(page.locator('#cmpBar [data-setting="years"][data-value="10"]')).toHaveAttribute("aria-pressed", "true");
  const bad = await page.locator("#cmpBar .segs button:visible").evaluateAll((bs) =>
    bs
      .filter((b) => {
        const r = document.createRange();
        r.selectNodeContents(b);
        const t = r.getBoundingClientRect(),
          k = b.getBoundingClientRect(),
          s = b.parentElement!.getBoundingClientRect();
        return (
          Math.abs((t.left + t.right) / 2 - (k.left + k.right) / 2) > 0.6 ||
          k.left < s.left + 2 ||
          k.right > s.right - 2
        );
      })
      .map((b) => b.textContent)
  );
  expect(bad).toEqual([]);
});

test("0 km a year: the profile still tells cars apart by economy, and the hints use the chosen period", async ({
  page
}) => {
  await openApp(page, {
    unfold: true,
    storage: savedWith(["octavia", "tesla3"], { shared: { km: 0 } }),
    hash: "#compare"
  });
  await expect(page.locator("#radarBig .radar-pt")).not.toHaveCount(0);
  const hints = [];
  for (const dot of await page.locator("#radarBig .radar-pt").all()) {
    await dot.hover({ force: true });
    hints.push((await page.locator("#ctip .tl").allTextContents()).join(", "));
  }
  const economy = hints.filter((hint) => hint.startsWith("Економність"));
  expect(economy).toHaveLength(2);
  expect(economy[0]).not.toBe(economy[1]);
  for (const hint of economy) expect(hint).toMatch(/: [1-9]\d*\u00A0грн .* на 100 км, краще за \d+% авто$/);
  await expect(page.locator("#rank .rbar i").first()).toHaveAttribute("data-tip", /на місяць$/);
});

test("the table marks every car with the best value, not only one of the equal ones", async ({ page }) => {
  await openApp(page, { unfold: true, storage: savedWith(["octavia", "logan", "outlander-phev"]), hash: "#compare" });
  const insurance = page.locator("#starCmp tr", { hasText: "Страховка" }).locator("td:not(:first-child)");
  const cells = await insurance.evaluateAll((all) =>
    all.map((td) => ({ sum: td.textContent, isBest: td.className === "best" }))
  );
  const best = cells.find(({ isBest }) => isBest)!.sum;
  expect(cells.filter(({ isBest }) => isBest)).toHaveLength(2);
  expect(cells.map(({ sum }) => sum === best)).toEqual(cells.map(({ isBest }) => isBest));
});
