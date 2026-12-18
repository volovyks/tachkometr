// «Поділитися підбіркою»: посилання #compare=…, системне меню «Поділитися» на телефоні, відкриття чужої підбірки й повернення свого списку.
"use strict";
const { test, expect, openApp, savedWith, starredIds, pickCars } = require("./helpers");

// Буфер обміну й системне меню «Поділитися» підмінюються: перевірка бачить, що саме сайт туди передав.
async function stubShare(page, { share }) {
  await page.addInitScript((share) => {
    window.__copied = []; window.__shared = [];
    const clip = { writeText: (t) => { window.__copied.push(t); return Promise.resolve(); }, readText: () => Promise.resolve(window.__copied.at(-1) || "") };
    Object.defineProperty(navigator, "clipboard", { value: clip, configurable: true });
    if (share) Object.defineProperty(navigator, "share", { value: (d) => { window.__shared.push(d); return Promise.resolve(); }, configurable: true });
    else try { delete Navigator.prototype.share; } catch (e) {}
  }, share);
}

test.describe("поділитися підбіркою", () => {
  test("на комп’ютері копіює посилання з усіма авто порівняння", async ({ page, isMobile }) => {
    test.skip(isMobile, "на телефоні — системне меню, див. наступну перевірку");
    const ids = pickCars(3);
    await stubShare(page, { share: false });
    await openApp(page, { storage: savedWith(ids), hash: "#compare" });
    const b = page.locator("#shareCmp");
    await expect(b).toBeVisible();
    await b.click();
    await expect(b.locator(".sl")).toContainText("Посилання скопійовано");
    const url = await page.evaluate(() => window.__copied.at(-1));
    expect(url).toMatch(/#compare=/);
    expect(decodeURIComponent(url.split("#compare=")[1]).split(",").sort()).toEqual([...ids].sort());
    // напис повертається
    await expect(b.locator(".sl")).toHaveText("Поділитися підбіркою", { timeout: 5000 });
  });

  test("на телефоні відкриває системне меню з назвами авто", async ({ page, isMobile }) => {
    test.skip(!isMobile, "лише для сенсорних екранів");
    const ids = pickCars(2);
    await stubShare(page, { share: true });
    await openApp(page, { storage: savedWith(ids), hash: "#compare" });
    await page.locator("#shareCmp").click();
    await expect.poll(() => page.evaluate(() => window.__shared.length)).toBe(1);
    const d = await page.evaluate(() => window.__shared[0]);
    expect(d.url).toMatch(/#compare=/);
    expect(d.text).toMatch(/^Моя підбірка авто: /);
    expect(decodeURIComponent(d.url.split("#compare=")[1]).split(",").sort()).toEqual([...ids].sort());
  });

  test("посилання на підбірку відкриває саме ці авто в порівнянні", async ({ page }) => {
    const ids = pickCars(2);
    await openApp(page, { hash: "#compare=" + ids.join(","), tour: true });
    await expect(page.locator("#tab-compare")).toHaveAttribute("aria-selected", "true");
    await expect(page).toHaveURL(/#compare$/);
    await expect(page.locator("#starCmp table.cmp thead th:not(:first-child)")).toHaveCount(2);
    for (const id of ids) await expect(page.locator(`#starCmp [data-select="${id}"]`)).toBeVisible();
    // свого списку не було — нема що повертати
    await expect(page.locator("#sharedNote")).toBeHidden();
    // і перший візит за посиланням не перекривається підказками
    await page.waitForTimeout(800); // підказки з’являються через 350 мс після завантаження
    await expect(page.locator(".tour")).toHaveCount(0);
  });

  test("чужа підбірка замінює свій список, а «Повернути мій список» його повертає", async ({ page }) => {
    const [a, b, c, d] = pickCars(4);
    await openApp(page, { storage: savedWith([a, b]), hash: "#compare=" + [c, d].join(",") });
    await expect(page.locator("#sharedNote")).toBeVisible();
    await expect(page.locator("#sharedNoteText")).toContainText("2 авто");
    await expect.poll(async () => (await starredIds(page)).sort()).toEqual([c, d].sort());
    await page.locator("#sharedUndo").click();
    await expect(page.locator("#sharedNote")).toBeHidden();
    await expect.poll(async () => (await starredIds(page)).sort()).toEqual([a, b].sort());
    await expect(page.locator(`#starCmp [data-select="${a}"]`)).toBeVisible();
  });

  test("невідомі id у посиланні пропускаються", async ({ page }) => {
    const [a] = pickCars(1);
    await openApp(page, { hash: "#compare=" + a + ",nema-takoho-avto" });
    await expect(page.locator("#starCmp table.cmp thead th:not(:first-child)")).toHaveCount(1);
  });
});
