// Settings: own mileage, the "змінено" mark and going back to the default, prices, currency, "Скинути все", "?" tips and "Як ми рахуємо".
"use strict";
const { test, expect, openApp, goTab, savedWith, saved, money, pickCars, expectNoSideScroll } = require("./helpers");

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
    const p0 = Number(await page.locator("#fuelPrice").inputValue());
    await page.locator("#fuelPrice").fill(String(+(p0 * 2).toFixed(2)));
    await expect(page.locator("#priceSum")).toContainText("Змінено цін: 1");
    await page.reload();
    await expect(page.locator("#tab-settings")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#fuelPrice")).toHaveValue(String(+(p0 * 2).toFixed(2)));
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

  test("валюта: гривня перераховує ціни в полях і на сайті", async ({ page }) => {
    await openApp(page, { hash: "#settings" });
    const usd = Number(await page.locator("#fuelPrice").inputValue());
    await page.locator('#curSeg [data-currency="UAH"]').click();
    await expect(page.locator('#curSeg [data-currency="UAH"]')).toHaveAttribute("aria-pressed", "true");
    await expect.poll(async () => Number(await page.locator("#fuelPrice").inputValue())).toBeGreaterThan(usd * 20);
    await expect(page.locator('#pricePanel .unit[data-unit="л"]').first()).toContainText("грн");
    await goTab(page, "browse");
    await expect(page.locator("#carList li.mrow .price").first()).toContainText("грн");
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

test("звідки ціни: на телефоні згорнуто в один рядок, на комп’ютері відкрито", async ({ page }) => {
  await openApp(page, { hash: "#settings" });
  const box = page.locator("#priceNotes");
  if (page.viewportSize().width < 700) {
    await expect(page.locator("#rateNote")).toBeHidden();
    await box.locator("summary").click();
    await expect(page.locator("#rateNote")).toBeVisible();
  } else {
    await expect(page.locator("#rateNote")).toBeVisible();
    await expect(box.locator("summary")).toBeHidden();
  }
});

test("«Як ми рахуємо» на телефоні — окремий екран, «Назад» повертає в налаштування", async ({ page }) => {
  test.skip(page.viewportSize().width >= 700, "лише телефон");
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
