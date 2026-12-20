// Settings: own mileage, the "змінено" mark and going back to the default, prices, currency, "Скинути все", "?" tips and "Як ми рахуємо".
"use strict";
const { test, expect, openApp, goTab, savedWith, saved, money, pickCars, expectNoSideScroll, openCard } = require("./helpers");

const num = (v) => Number(String(v).replace(",", "."));
const shown = (n) => String(n).replace(".", ",");
// fuel and electricity prices sit folded under their heading: a tap on it opens them
const openPrices = (page) => page.locator("#pricePanel > summary").click();
const firstCost = async (page) => money(await page.locator("#starCmp table.cmp tbody tr:nth-child(2) td").nth(1).textContent());

test.describe("налаштування", () => {
  test("відкриваються без горизонтальної прокрутки й зі стандартними значеннями", async ({ page }) => {
    await openApp(page, { hash: "#settings" });
    await expect(page.locator("#tab-settings")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#pane-settings .chg")).toHaveCount(0);
    await expect(page.locator("#km")).not.toHaveValue("");
    await expect(page.locator("#fuelPrice")).not.toHaveValue("");
    await expectNoSideScroll(page);
  });

  test("свій пробіг змінює вартість, позначається як змінений і повертається до стандарту", async ({ page, hasTouch }) => {
    await openApp(page, { storage: savedWith(pickCars(1)), hash: "#compare" });
    const cost0 = await firstCost(page);
    await goTab(page, "settings");
    const km0 = await page.locator("#km").inputValue();
    await page.locator("#km").fill("40000");
    const box = page.locator("#km").locator("xpath=ancestor::div[contains(@class,'f ')][1]");
    await expect(box).toHaveClass(/\bchg\b/);
    const def = box.locator(".defb");
    await expect(def).toContainText("Стандарт");
    await expect.poll(async () => (await saved(page))?.shared?.km).toBe(40000);
    await goTab(page, "compare");
    expect(await firstCost(page)).toBeGreaterThan(cost0);
    await goTab(page, "settings");
    // on a touch screen use a tap: a mouse click in WebKit emulation after the page shifts "hovers" the neighbouring "?" and opens its tip
    if (hasTouch) await def.tap(); else await def.click();
    await expect(page.locator("#km")).toHaveValue(km0);
    await expect(box).not.toHaveClass(/\bchg\b/);
    await goTab(page, "compare");
    expect(await firstCost(page)).toBe(cost0);
  });

  test("зміна ціни пального підсумовується над цінами й зберігається після перезавантаження", async ({ page }) => {
    await openApp(page, { hash: "#settings" });
    const p0 = num(await page.locator("#fuelPrice").inputValue());
    await openPrices(page);
    await page.locator("#fuelPrice").fill(shown(+(p0 * 2).toFixed(2)));
    await expect(page.locator("#priceSum")).toContainText("Змінено цін: 1");
    await page.reload();
    await expect(page.locator("#tab-settings")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#fuelPrice")).toHaveValue(shown(+(p0 * 2).toFixed(2)));
  });

  test("кома в ціні — десяткова частина, а не зайва цифра; надто велике число підсвічується", async ({ page }) => {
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

  test("тап у числове поле виділяє число, тож нове замінює старе", async ({ page }) => {
    await openApp(page, { hash: "#settings" });
    await page.locator("#km").click({ position: { x: 4, y: 8 } });
    await page.keyboard.type("12000");
    await expect(page.locator("#km")).toHaveValue("12000");
  });

  test("перемикачі КАСКО й обслуговування змінюють вартість", async ({ page }) => {
    await openApp(page, { storage: savedWith(pickCars(1)), hash: "#compare" });
    const cost0 = await firstCost(page);
    await goTab(page, "settings");
    const v = await page.locator('.tgl[data-for="kasko"] > [data-v]:not([aria-pressed="true"])').last().getAttribute("data-v");
    const kasko = page.locator(`.tgl[data-for="kasko"] > [data-v="${v}"]`);
    await kasko.click();
    await expect(kasko).toHaveAttribute("aria-pressed", "true");
    await goTab(page, "compare");
    expect(await firstCost(page)).not.toBe(cost0);
  });

  test("валюта: за замовчуванням гривня, долар перераховує ціни в полях і на сайті", async ({ page }) => {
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

  test("«Скинути все» з підтвердженням прибирає порівняння й зміни", async ({ page }) => {
    await openApp(page, { storage: savedWith(pickCars(2), { shared: { km: 25000 } }), hash: "#settings" });
    await expect(page.locator("#km")).toHaveValue("25000");
    const reset = page.locator("#reset");
    await reset.click();
    await expect(reset).toContainText("Точно?");
    await reset.click();
    await expect(reset).toContainText("Скинуто");
    await expect(page.locator("#km")).not.toHaveValue("25000");
    await expect(page.locator("#tabCount")).toBeHidden();
    await expect(page.locator("#pane-settings .chg")).toHaveCount(0);
  });

  test("кнопка «?» показує пояснення з посиланням на розрахунок", async ({ page }) => {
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

  test("посилання #how-dep відкриває розділ «Як ми рахуємо» про знецінення", async ({ page }) => {
    await openApp(page, { hash: "#how-dep" });
    await expect(page.locator("#tab-settings")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#how")).toHaveAttribute("open", "");
    await expect(page.locator("#how-dep")).toBeInViewport();
  });
});

test("ціни на пальне й електрику згорнуті під заголовком; тап розгортає, зміна видна в підсумку", async ({ page }) => {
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

test("звідки ціни: згорнуто в один рядок, тап розгортає", async ({ page }) => {
  await openApp(page, { hash: "#settings" });
  await openPrices(page);
  const box = page.locator("#priceNotes");
  await expect(page.locator("#rateNote")).toBeHidden();
  await box.locator("summary").click();
  await expect(page.locator("#rateNote")).toBeVisible();
});

test("«Як ми рахуємо» — окремий екран, «Назад» повертає в налаштування", async ({ page }) => {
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

test("«Як ми рахуємо» з картки: «Назад» повертає картку, а не налаштування", async ({ page }) => {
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

test("вкладка «Налаштування» закриває «Як ми рахуємо»", async ({ page }) => {
  await openApp(page, { hash: "#settings" });
  await page.locator("#how > summary").click();
  await expect(page.locator("body")).toHaveClass(/howscreen/);
  await page.locator("#tab-settings").click();
  await expect(page.locator("body")).not.toHaveClass(/howscreen/);
  await expect(page.locator("#how")).not.toHaveAttribute("open", "");
});
