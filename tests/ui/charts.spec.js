// Графіки порівняння й налаштування, яких не торкаються інші файли: ГБО, місто/траса, зарядка вдома, нічний тариф.
"use strict";
const { test, expect, openApp, savedWith, goTab, money } = require("./helpers");

// вартість першого авто в таблиці «Детально про кожне авто»
const firstCost = async (page) => money(await page.locator("#starCmp table.cmp tbody tr:nth-child(2) td").nth(1).textContent());

test.describe("графіки порівняння", () => {
  test("«Скільки грошей забере авто»: лінія й підпис для кожного авто, підказка при наведенні", async ({ page }) => {
    await openApp(page, { unfold: true, storage: savedWith(["octavia", "tesla3", "logan"]), hash: "#compare" });
    await expect(page.locator("#cumChart .ln")).toHaveCount(3);
    const legend = page.locator("#cumLegend li");
    await expect(legend).toHaveCount(3);
    await expect(legend.first()).toContainText("грн");
    const chart = page.locator("#cumChart");
    // прокрутка ховає підказку (app.js), тож спершу прокручуємо й чекаємо, доки подія scroll пройде
    await chart.scrollIntoViewIfNeeded();
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const b = await chart.boundingBox();
    await chart.click({ position: { x: b.width * 0.6, y: b.height * 0.5 } }); // натискання: так само, як дотик на телефоні
    const tip = page.locator("#ctip");
    await expect(tip).toHaveClass(/show/);
    await expect(tip.locator(".tr")).toHaveCount(3);
  });

  test("профіль характеристик: великий радар, підписи й малий профіль для кожного авто", async ({ page }) => {
    await openApp(page, { storage: savedWith(["octavia", "tesla3"]), hash: "#compare" });
    await expect(page.locator("#radarBig")).not.toBeEmpty();
    await expect(page.locator("#radarLegend li")).not.toHaveCount(0);
    await expect(page.locator("#radarGrid svg")).toHaveCount(2);
  });

  test("розділи порівняння згорнуті з коротким підсумком, розгортаються заголовком, вибір пам’ятається", async ({ page }) => {
    await openApp(page, { storage: savedWith(["octavia", "tesla3"]), hash: "#compare" });
    const tog = (k) => page.locator(`.ftog[data-fold="${k}"]`);
    // спершу всі три згорнуті, але профіль і гроші показують коротко по кожному авто
    for (const k of ["radar", "cum", "star"]) await expect(tog(k)).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#radarBig")).toBeHidden();
    await expect(page.locator("#cumChart")).toBeHidden();
    await expect(page.locator("#starCmp")).toBeHidden();
    await expect(page.locator("#radarSum .rsn")).toHaveCount(2);
    await expect(page.locator("#radarSum")).toBeVisible();
    await expect(page.locator("#cumSum li")).toHaveCount(2);
    await expect(page.locator("#cumSum li").first()).toContainText("грн");
    // «?» у заголовку відкриває пояснення, а не розгортає розділ
    await page.locator("#cumPanel .hq").click();
    await expect(tog("cum")).toHaveAttribute("aria-expanded", "false");
    await page.keyboard.press("Escape");
    await tog("radar").click();
    await expect(tog("radar")).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("#radarBig")).toBeVisible();
    await expect(page.locator("#radarGrid svg")).toHaveCount(2);
    await tog("cum").click();
    await expect(page.locator("#cumChart")).toBeVisible();
    await expect(page.locator("#cumChart .ln")).toHaveCount(2);
    await expect(page.locator("#cumSum")).toBeHidden(); // розгорнуте — графік замість короткого списку
    await tog("radar").click();
    await expect(page.locator("#radarBig")).toBeHidden();
    await page.reload();
    await expect(tog("radar")).toHaveAttribute("aria-expanded", "false");
    await expect(tog("cum")).toHaveAttribute("aria-expanded", "true");
    await expect(tog("star")).toHaveAttribute("aria-expanded", "false");
    await tog("star").click();
    await expect(page.locator("#starCmp table.cmp")).toBeVisible();
    // згортається й шевроном праворуч у заголовку, і кнопкою «Згорнути» в кінці розділу
    await page.locator("#starPanel > h2 > .chev").click();
    await expect(tog("star")).toHaveAttribute("aria-expanded", "false");
    await page.locator("#cumPanel [data-fold-close]").click();
    await expect(tog("cum")).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#cumChart")).toBeHidden();
    await expect(tog("cum")).toBeInViewport();
  });

  test("без авто графіки порожні", async ({ page }) => {
    await openApp(page, { hash: "#compare" });
    await expect(page.locator("#cumChart .ln")).toHaveCount(0);
    await expect(page.locator("#radarGrid svg")).toHaveCount(0);
  });
});

test.describe("налаштування пального й зарядки", () => {
  test("ГБО «Поставлю» змінює вартість бензинового авто", async ({ page }) => {
    await openApp(page, { storage: savedWith(["octavia"]), hash: "#compare" });
    const cost0 = await firstCost(page);
    await goTab(page, "settings");
    const put = page.locator('.tgl[data-for="gbo"] > [data-v="2"]');
    await put.click();
    await expect(put).toHaveAttribute("aria-pressed", "true");
    await goTab(page, "compare");
    expect(await firstCost(page)).not.toBe(cost0);
  });

  test("більше міста — дорожче пальне", async ({ page }) => {
    await openApp(page, { storage: savedWith(["octavia"], { shared: { cityShare: 0 } }), hash: "#compare" });
    const highway = await firstCost(page);
    await goTab(page, "settings");
    await page.locator("#cityShare").fill("100");
    await goTab(page, "compare");
    expect(await firstCost(page)).toBeGreaterThan(highway);
  });

  test("електро: зарядка вдома й нічний тариф здешевлюють поїздки", async ({ page }) => {
    await openApp(page, { storage: savedWith(["tesla3"], { shared: { homeShare: 0, night: 0 } }), hash: "#compare" });
    const pub = await firstCost(page);
    await goTab(page, "settings");
    await page.locator("#homeShare").fill("100");
    await goTab(page, "compare");
    const home = await firstCost(page);
    expect(home).toBeLessThan(pub);
    await goTab(page, "settings");
    await page.locator('label[for="night"]').click();
    await expect(page.locator("#night")).toBeChecked();
    await goTab(page, "compare");
    expect(await firstCost(page)).toBeLessThan(home);
  });
});
