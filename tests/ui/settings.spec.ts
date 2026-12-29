// Settings: own mileage, the "змінено" mark and going back to the default, prices, currency, "Скинути все", "?" tips and "Як ми рахуємо".
import type { Page } from "@playwright/test";
import {
  test,
  expect,
  openApp,
  goTab,
  savedWith,
  saved,
  money,
  pickCars,
  expectNoSideScroll,
  openCard
} from "./helpers.ts";

const num = (v: string | number) => Number(String(v).replace(",", "."));
const shown = (n: string | number) => String(n).replace(".", ",");
// fuel and electricity prices sit folded under their heading: a tap on it opens them
const openPrices = (page: Page) => page.locator("#pricePanel > summary").click();
const firstCost = async (page: Page) =>
  money(await page.locator("#starCmp table.cmp tbody tr:nth-child(2) td").nth(1).textContent());

test.describe("settings", () => {
  test("open without horizontal scrolling and with default values", async ({ page }) => {
    await openApp(page, { hash: "#settings" });
    await expect(page.locator("#tab-settings")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#pane-settings .defb")).toHaveCount(0);
    await expect(page.locator("#km")).not.toHaveValue("");
    await expect(page.locator("#fuelPrice")).not.toHaveValue("");
    await expectNoSideScroll(page);
  });

  test("own mileage changes the cost, offers the standard one and returns to the default", async ({
    page,
    hasTouch
  }) => {
    await openApp(page, { storage: savedWith(pickCars(1)), hash: "#compare" });
    const cost0 = await firstCost(page);
    await goTab(page, "settings");
    const km0 = await page.locator("#km").inputValue();
    await page.locator("#km").fill("40000");
    const box = page.locator("#km").locator("xpath=ancestor::div[contains(@class,'f ')][1]");
    const def = box.locator(".defb");
    await expect(def).toContainText("Стандарт");
    await expect.poll(async () => (await saved(page))?.shared?.km).toBe(40000);
    await goTab(page, "compare");
    expect(await firstCost(page)).toBeGreaterThan(cost0);
    await goTab(page, "settings");
    // on a touch screen use a tap: a mouse click in WebKit emulation after the page shifts "hovers" the neighbouring "?" and opens its tip
    if (hasTouch) await def.tap();
    else await def.click();
    await expect(page.locator("#km")).toHaveValue(km0);
    await expect(box.locator(".defb")).toHaveCount(0);
    await goTab(page, "compare");
    expect(await firstCost(page)).toBe(cost0);
  });

  test("a fuel price change is summarised above the prices and survives a reload", async ({ page }) => {
    await openApp(page, { hash: "#settings" });
    const p0 = num(await page.locator("#fuelPrice").inputValue());
    await openPrices(page);
    await page.locator("#fuelPrice").fill(shown(+(p0 * 2).toFixed(2)));
    await expect(page.locator("#priceSum")).toContainText("Змінено цін: 1");
    await page.reload();
    await expect(page.locator("#tab-settings")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#fuelPrice")).toHaveValue(shown(+(p0 * 2).toFixed(2)));
  });

  test("a mileage below 0 or above 250 000 is red, explained and replaced with the standard one", async ({ page }) => {
    await openApp(page, { hash: "#settings" });
    const km = page.locator("#km");
    const box = page.locator('.f[data-field="km"]');
    const note = box.locator(".numwarn");
    await km.fill("120000"); // a lot, but allowed: no hint
    await expect(note).toHaveCount(0);
    await expect.poll(async () => (await saved(page))?.shared?.km).toBe(120000);
    await km.fill("300000");
    await expect(box).toHaveClass(/numbad/);
    await expect(note).toContainText(/250\s000/);
    await expect.poll(async () => (await saved(page))?.shared?.km).toBeUndefined();
    await km.blur();
    await expect(km).toHaveValue("15000");
    await expect(note).toContainText(/Поставили стандартні 15\s000 км/);
    await km.fill("-5");
    await expect(note).toContainText("меншим за 0");
    await km.fill("250000");
    await expect(box).not.toHaveClass(/numbad/);
    await expect(note).toHaveCount(0);
    await expect.poll(async () => (await saved(page))?.shared?.km).toBe(250000);
    await km.fill("-5");
    await page.locator('#kmSeg [data-setting="km"][data-value="10000"]').click();
    await expect(box).not.toHaveClass(/numbad/);
    await expect(km).toHaveValue("10000");
  });

  test("own electricity share of plug-in hybrids is saved and returns to the automatic one", async ({ page }) => {
    await openApp(page, { hash: "#settings" });
    const box = page.locator('.f[data-field="phevEl"]');
    await expect(page.locator("#phevElLbl")).toHaveText("На електриці ≈45%");
    await expect(box.locator(".defb")).toHaveCount(0);
    await page.locator("#phevEl").fill("0");
    await expect(page.locator("#phevElLbl")).toHaveText("На електриці 0%");
    await expect.poll(async () => (await saved(page))?.shared?.phevEl).toBe(0);
    await page.reload();
    await expect(page.locator("#phevElLbl")).toHaveText("На електриці 0%");
    await box.locator(".defb").click();
    await expect(page.locator("#phevElLbl")).toHaveText("На електриці ≈45%");
    await expect.poll(async () => (await saved(page))?.shared?.phevEl).toBeUndefined();
  });

  test("a price typed in hryvnias stays the same when the exchange rate changes", async ({ page }) => {
    await openApp(page, { hash: "#settings" });
    await openPrices(page);
    await page.locator("#fuelPrice").fill("80");
    await expect.poll(async () => (await saved(page))?.fxRate).toBeGreaterThan(0);
    await page.route("**/defaults.json*", async (route) => {
      const r = await route.fetch();
      const d = await r.json();
      d.currency.rates.UAH *= 1.1;
      await route.fulfill({ response: r, json: d });
    });
    await page.reload();
    await expect(page.locator("#fuelPrice")).toHaveValue("80");
  });

  test("a comma in a price is the decimal part, not an extra digit; a too-large number is highlighted", async ({
    page
  }) => {
    await openApp(page, { hash: "#settings" });
    await page.locator('#curSeg [data-currency="USD"]').click(); // saved prices are in dollars: type them in dollars
    await openPrices(page);
    const f = page.locator("#fuelPrice");
    await f.fill("1,8");
    await expect.poll(async () => (await saved(page))?.shared?.fuelPrice).toBeCloseTo(1.8, 5);
    await f.fill("1.9");
    await expect.poll(async () => (await saved(page))?.shared?.fuelPrice).toBeCloseTo(1.9, 5);
    await f.fill("18");
    await expect(page.locator("#pricePanel .numwarn")).toContainText("Перевірте кому");
    // a field cleared to type anew keeps the last number, and shows it again when you leave
    await f.fill("");
    await expect.poll(async () => (await saved(page))?.shared?.fuelPrice).toBe(18);
    await page.locator("#km").focus();
    await expect(f).toHaveValue("18");
  });

  test("a tap in a number field selects the number, so a new one replaces it", async ({ page }) => {
    await openApp(page, { hash: "#settings" });
    await page.locator("#km").click({ position: { x: 4, y: 8 } });
    await page.keyboard.type("12000");
    await expect(page.locator("#km")).toHaveValue("12000");
  });

  test("the comprehensive insurance and servicing toggles change the cost", async ({ page }) => {
    await openApp(page, { storage: savedWith(pickCars(1)), hash: "#compare" });
    const cost0 = await firstCost(page);
    await goTab(page, "settings");
    const v = await page.locator('[data-setting="kasko"]:not([aria-pressed="true"])').last().getAttribute("data-value");
    const kasko = page.locator(`[data-setting="kasko"][data-value="${v}"]`);
    await kasko.click();
    await expect(kasko).toHaveAttribute("aria-pressed", "true");
    await goTab(page, "compare");
    expect(await firstCost(page)).not.toBe(cost0);
  });

  test("currency: hryvnia by default, dollar recalculates prices in the fields and on the site", async ({ page }) => {
    await openApp(page, { hash: "#settings" });
    await expect(page.locator('#curSeg [data-currency="UAH"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator('#perSeg [data-period="month"]')).toHaveAttribute("aria-pressed", "true");
    const uah = num(await page.locator("#fuelPrice").inputValue());
    await page.locator('#curSeg [data-currency="USD"]').click();
    await expect(page.locator('#curSeg [data-currency="USD"]')).toHaveAttribute("aria-pressed", "true");
    await expect.poll(async () => num(await page.locator("#fuelPrice").inputValue())).toBeLessThan(uah / 20);
    await expect(page.locator('#pricePanel .unit[data-unit="л"]').first()).toContainText("$");
    await goTab(page, "browse");
    await expect(page.locator("#carList li.mrow .price").first()).toContainText("$");
  });

  test("«Скинути все» with confirmation clears the comparison and the changes", async ({ page }) => {
    await openApp(page, { storage: savedWith(pickCars(2), { shared: { km: 25000 } }), hash: "#settings" });
    await expect(page.locator("#km")).toHaveValue("25000");
    const reset = page.locator("#reset");
    await reset.click();
    await expect(reset).toContainText("Точно?");
    await reset.click();
    await expect(reset).toContainText("Скинуто");
    await expect(page.locator("#km")).not.toHaveValue("25000");
    await expect(page.locator("#tabCount")).toBeHidden();
    await expect(page.locator("#pane-settings .defb")).toHaveCount(0);
  });

  test("the «?» button shows an explanation with a link to the calculation", async ({ page }) => {
    await openApp(page, { hash: "#settings" });
    await page.locator('#pane-settings .hq[data-help="km"]').click();
    const pop = page.locator("#hpop");
    await expect(pop).toBeVisible();
    await expect(pop).not.toBeEmpty();
    const more = pop.locator("[data-howlink]");
    if (await more.count()) {
      const sec = await more.getAttribute("data-howlink");
      await more.click();
      await expect(page).toHaveURL(new RegExp("#how-" + sec + "$"));
      await expect(page.locator("#how")).toHaveAttribute("open", "");
      await expect(page.locator("#how-" + sec)).toBeInViewport();
    }
  });

  test("a #how-dep link opens the «Як ми рахуємо» section on depreciation", async ({ page }) => {
    await openApp(page, { hash: "#how-dep" });
    await expect(page.locator("#tab-settings")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#how")).toHaveAttribute("open", "");
    await expect(page.locator("#how-dep")).toBeInViewport();
  });
});

test("fuel and electricity prices are folded under the header; a tap expands them, a change shows in the summary", async ({
  page
}) => {
  await openApp(page, { hash: "#settings" });
  await expect(page.locator("#pricePanel")).not.toHaveAttribute("open", "");
  await expect(page.locator("#fuelPrice")).toBeHidden();
  await expect(page.locator("#priceSum")).toBeVisible();
  await openPrices(page);
  await expect(page.locator("#fuelPrice")).toBeVisible();
  await expect(page.locator("#elecPrice")).toBeVisible();
  await page.locator("#pricePanel > summary").click();
  await expect(page.locator("#fuelPrice")).toBeHidden();
});

test("where prices come from: folded into one row, a tap expands it", async ({ page }) => {
  await openApp(page, { hash: "#settings" });
  await openPrices(page);
  const box = page.locator("#priceNotes");
  await expect(page.locator("#rateNote")).toBeHidden();
  await box.locator("summary").click();
  await expect(page.locator("#rateNote")).toBeVisible();
});

test("«Як ми рахуємо» is a separate screen, Back returns to settings", async ({ page }) => {
  await openApp(page, { hash: "#settings" });
  await page.locator("#how > summary").click();
  await expect(page.locator("body")).toHaveClass(/howscreen/);
  await expect(page.locator("#pricePanel")).toBeHidden();
  await expect(page.locator("#how .howback")).toBeVisible();
  await page.goBack();
  await expect(page.locator("#how")).not.toHaveAttribute("open", "");
  await expect(page.locator("body")).not.toHaveClass(/howscreen/);
  await expect(page.locator("#pricePanel")).toBeVisible();
  await expect(page.locator("#pane-settings")).toBeVisible();
});

test("«Як ми рахуємо» from the card: Back returns to the card, not settings", async ({ page }) => {
  await openApp(page);
  await openCard(page);
  const hq = page.locator('#details .hq[data-help="total"]').first();
  await hq.scrollIntoViewIfNeeded();
  await hq.click();
  await page.locator("#hpop [data-howlink]").click();
  await expect(page.locator("#how")).toHaveAttribute("open", "");
  await expect(page.locator("#details")).not.toHaveAttribute("open", "");
  await expect(page.locator("#how .howback")).toContainText("До авто");
  await page.goBack();
  await expect(page.locator("#details")).toHaveAttribute("open", "");
  await expect(page.locator("#tab-browse")).toHaveAttribute("aria-selected", "true");
  await page.goBack();
  await expect(page.locator("#details")).not.toHaveAttribute("open", "");
});

test("the «Налаштування» tab closes «Як ми рахуємо»", async ({ page }) => {
  await openApp(page, { hash: "#settings" });
  await page.locator("#how > summary").click();
  await expect(page.locator("body")).toHaveClass(/howscreen/);
  await page.locator("#tab-settings").click();
  await expect(page.locator("body")).not.toHaveClass(/howscreen/);
  await expect(page.locator("#how")).not.toHaveAttribute("open", "");
});
