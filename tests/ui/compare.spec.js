// Comparison: empty state, cars from the catalog, table, years and mileage, removing, keeping between visits.
"use strict";
const { test, expect, openApp, openCard, goTab, savedWith, starredIds, money, pickCars, expectNoSideScroll, isPhone } = require("./helpers");

const cmpCols = (page) => page.locator("#starCmp table.cmp thead th:not(:first-child)");
/** Values of a comparison table row by its label (first column). */
const cmpRow = (page, label) => page.locator("#starCmp table.cmp tbody tr").filter({ has: page.locator("td:first-child", { hasText: label }) }).first();
async function yearlyCosts(page) {
  return (await cmpRow(page, /^Вартість на (рік|місяць)$/).locator("td:not(:first-child)").allTextContents()).map(money);
}

test.describe("порівняння", () => {
  test("порожнє порівняння підказує, що робити, і веде до каталогу", async ({ page }) => {
    await openApp(page);
    await goTab(page, "compare");
    await expect(page.locator("#cmpEmpty")).toBeVisible();
    await expect(page.locator("#tabCount")).toBeHidden();
    await page.locator('#cmpEmpty [data-goto="browse"]').click();
    await expect(page.locator("#tab-browse")).toHaveAttribute("aria-selected", "true");
  });

  test("авто, додані з каталогу, стоять поруч у таблиці", async ({ page }) => {
    await openApp(page);
    const ids = [];
    for (const nth of [0, 1]) {
      await page.locator("#carList li.mrow .row").nth(nth).click();
      const b = page.locator("#details .cmpb");
      ids.push(await b.getAttribute("data-star"));
      await b.click();
      await expect(b).toHaveAttribute("aria-pressed", "true");
      await page.locator("#details [data-dt-close]:visible").first().click();
      await expect(page.locator("#details")).toBeHidden();
    }
    await expect(page.locator("#tabCount")).toHaveText("2");
    await goTab(page, "compare");
    await expect(page.locator("#cmpEmpty")).toBeHidden();
    await expect(cmpCols(page)).toHaveCount(2);
    const costs = await yearlyCosts(page);
    expect(costs.every((v) => v > 0)).toBe(true);
    // the cheapest in a row is highlighted
    await expect(cmpRow(page, /^Вартість на рік$/).locator("td.best")).toHaveCount(1);
    await expect.poll(async () => (await starredIds(page)).sort()).toEqual(ids.sort());
    await expectNoSideScroll(page);
  });

  test("рейтинг показує всі обрані авто від найдешевшого", async ({ page }) => {
    await openApp(page, { storage: savedWith(pickCars(3)), hash: "#compare" });
    await expect(page.locator("#tab-compare")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#tabCount")).toHaveText("3");
    await expect(cmpCols(page)).toHaveCount(3);
    await expect(page.locator("#rank")).toContainText("Найдешевше");
    const costs = await yearlyCosts(page);
    expect(costs).toEqual([...costs].sort((a, b) => a - b));
  });

  test("роки володіння й пробіг перераховують вартість", async ({ page }) => {
    await openApp(page, { storage: savedWith(pickCars(2)), hash: "#compare" });
    const c0 = await yearlyCosts(page);
    await page.locator('#cmpBar button[data-km="30000"]').click();
    await expect(page.locator('#cmpBar button[data-km="30000"]')).toHaveAttribute("aria-pressed", "true");
    await expect.poll(async () => (await yearlyCosts(page))[0]).toBeGreaterThan(c0[0]);
    const c1 = await yearlyCosts(page);
    await page.locator('#cmpBar button[data-years="10"]').click();
    await expect.poll(async () => (await yearlyCosts(page)).join()).not.toBe(c1.join());
    // the same buttons in settings show the same choice
    await goTab(page, "settings");
    await expect(page.locator('#pane-settings button[data-km="30000"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator('#pane-settings button[data-years="10"]')).toHaveAttribute("aria-pressed", "true");
  });

  test("«На місяць» і гривня з налаштувань діють і в порівнянні", async ({ page }) => {
    await openApp(page, { unfold: true, storage: savedWith(pickCars(2)), hash: "#compare" });
    const year = await yearlyCosts(page);
    await goTab(page, "settings");
    await page.locator('#perSeg [data-period="month"]').click();
    await goTab(page, "compare");
    await expect(cmpRow(page, /^Вартість на місяць$/)).toBeVisible();
    const m = await yearlyCosts(page);
    expect(Math.abs(m[0] * 12 - year[0])).toBeLessThanOrEqual(12);
    await goTab(page, "settings");
    await page.locator('#curSeg [data-currency="UAH"]').click();
    await goTab(page, "compare");
    await expect(cmpRow(page, /^Вартість на/).locator("td").nth(1)).toContainText("грн");
  });

  test("натискання на назву в таблиці відкриває картку цього авто", async ({ page }) => {
    const [a] = pickCars(2);
    await openApp(page, { unfold: true, storage: savedWith(pickCars(2)), hash: "#compare" });
    await page.locator(`#starCmp [data-select="${a}"]`).click();
    await expect(page.locator("#details")).toBeVisible();
    await expect(page.locator("#details .cmpb")).toHaveAttribute("data-star", a);
  });

  test("прибране з картки авто зникає з порівняння", async ({ page }) => {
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

  test("прибране авто можна повернути з плашки «Повернути»", async ({ page }) => {
    const [a, b] = pickCars(2);
    await openApp(page, { storage: savedWith([a, b]), hash: "#compare" });
    await page.locator(`#rank [data-star="${a}"]`).click();
    await expect(cmpCols(page)).toHaveCount(1);
    const undo = page.locator("#undo");
    await expect(undo).toBeVisible();
    await undo.getByRole("button", { name: "Повернути" }).click();
    await expect(undo).toBeHidden();
    await expect(cmpCols(page)).toHaveCount(2);
    await expect.poll(() => starredIds(page).then((x) => x.sort())).toEqual([a, b].sort());
  });

  test("«Назад» повертає на попередню вкладку", async ({ page }) => {
    await openApp(page, { hash: "#browse" });
    await page.locator("#tab-compare").click();
    await page.locator("#tab-settings").click();
    await page.goBack();
    await expect(page.locator("#tab-compare")).toHaveAttribute("aria-selected", "true");
    await page.goBack();
    await expect(page.locator("#tab-browse")).toHaveAttribute("aria-selected", "true");
  });

  test("обране й вкладка зберігаються після перезавантаження", async ({ page }) => {
    await openApp(page, { storage: savedWith(pickCars(2)) });
    await goTab(page, "compare");
    await page.reload();
    await expect(page.locator("#tab-compare")).toHaveAttribute("aria-selected", "true");
    await expect(cmpCols(page)).toHaveCount(2);
  });
});

test("роки й пробіг — по рядку, усі кнопки влазять в екран", async ({ page }) => {
  await openApp(page, { hash: "#compare", storage: savedWith(pickCars(3)) });
  const w = page.viewportSize().width;
  for (const sel of ['[data-years="10"]', '[data-km="30000"]']) {
    const b = await page.locator("#cmpBar " + sel).boundingBox();
    expect(b.x + b.width, sel + " у межах екрана").toBeLessThanOrEqual(w);
  }
  const lbl = await page.locator("#cmpBar .cbg").first().locator(".cbl").boundingBox();
  const seg = await page.locator("#cmpBar .cbg").first().locator(".segs").boundingBox();
  expect(Math.abs(lbl.y + lbl.height / 2 - (seg.y + seg.height / 2)), "підпис поруч із кнопками").toBeLessThan(12);
  // the story picture goes to the share menu, which only phones have
  if (isPhone(page)) await expect(page.locator('#cmpVerdict [data-cmpimg="story"]')).toBeVisible();
});
