// Model card: opening, choosing generation, version and year, closing (✕, Esc, "Назад"), link to the car, similar cars.
"use strict";
const { test, expect, openApp, openCard, starredIds, expectNoSideScroll, isPhone, pickCars } = require("./helpers");

// Opens the line «Покоління»/«Модифікація» on a phone; on a computer the choices are always shown.
async function openChoice(page, k) {
  const box = page.locator(`#details details.vsel:has([data-pick="${k}"])`);
  if (!(await box.count())) return;
  if ((await box.getAttribute("open")) === null) await box.locator("summary").click();
}

const title = (page) => page.locator("#dtTitle");
const closeBtn = (page) => page.locator("#details [data-dt-close]:visible").first();

test.describe("картка моделі", () => {
  test("відкривається з рядка списку й показує назву, вартість і вибір версії", async ({ page }) => {
    await openApp(page);
    const name = (await page.locator("#carList li.mrow .row").first().locator(".nm").evaluate((e) => [...e.childNodes].find((n) => n.nodeType === 3).textContent)).trim();
    const dlg = await openCard(page);
    await expect(page).toHaveURL(/#car=/);
    await expect(title(page)).toContainText(name);
    await expect(dlg.locator(".cmpb")).toBeVisible();
    await expect(dlg.locator('[data-pick="year"]').first()).toBeVisible();
    await expect(dlg).toContainText(/\$\s?\d/);
    await expectNoSideScroll(page);
  });

  test("«Скільки коштує» ділить вартість на «З кишені» й «Невидимі», і суми груп складаються в загальну", async ({ page }) => {
    await openApp(page);
    const dlg = await openCard(page, "Octavia");
    const groups = dlg.locator(".rgrp");
    await expect(groups).toHaveCount(2);
    await expect(groups.nth(0)).toContainText("З кишені");
    await expect(groups.nth(1)).toContainText("Невидимі");
    await expect(dlg.locator(".rgrp + .rows li")).toHaveCount(6);
    const num = (t) => +t.replace(/[^\d]/g, "");
    const sums = await groups.locator(".amt").allTextContents();
    const parts = await dlg.locator(".rows li > .amt").evaluateAll((els) => els.map((e) => e.firstChild.textContent));
    const total = parts.reduce((a, t) => a + num(t), 0);
    // each sum is rounded on its own, so they may differ by a few units
    expect(Math.abs(num(sums[0]) + num(sums[1]) - total)).toBeLessThanOrEqual(30);
  });

  test("старе посилання «Моє авто» (#my=<id>~<тис. км>) відкриває картку цієї версії", async ({ page }) => {
    const id = pickCars(1)[0];
    await openApp(page, { hash: "?s=my#my=" + encodeURIComponent(id) + "~25" });
    await expect(page.locator("#details")).toBeVisible();
    await expect(page).toHaveURL(/#car=/);
    expect(decodeURIComponent(page.url().split("#car=")[1])).toBe(id);
  });

  test("вибір іншого року, покоління й модифікації змінює версію в картці й адресі", async ({ page }) => {
    await openApp(page);
    await openCard(page, "Octavia");
    const url0 = page.url(), t0 = await title(page).textContent();

    const year = page.locator('#details [data-pick="year"][aria-pressed="false"]').first();
    const y = await year.getAttribute("data-v");
    await year.click();
    await expect(page.locator(`#details [data-pick="year"][data-v="${y}"]`)).toHaveAttribute("aria-pressed", "true");
    await expect(title(page)).toContainText(y);
    expect(page.url()).not.toBe(url0);

    // on a phone generation and modification are one line each; a tap opens the list
    await openChoice(page, "gen");
    const gen = page.locator('#details [data-pick="gen"][aria-pressed="false"]').first();
    const g = await gen.getAttribute("data-v");
    await gen.click();
    await expect(title(page)).toContainText(g);

    await openChoice(page, "ver");
    const ver = page.locator('#details [data-pick="ver"][aria-pressed="false"]').first();
    if (await ver.count()) {
      await ver.click();
      await expect(title(page)).not.toHaveText(t0);
    }
    // the card stays open the whole time
    await expect(page.locator("#details")).toBeVisible();
  });

  test("закривається кнопкою ✕ і повертає адресу списку", async ({ page }) => {
    await openApp(page);
    await openCard(page);
    await closeBtn(page).click();
    await expect(page.locator("#details")).toBeHidden();
    await expect(page).not.toHaveURL(/#car=/);
  });

  test("закривається клавішею Esc і повертає фокус на рядок", async ({ page, isMobile }) => {
    test.skip(isMobile, "клавіатура — лише на комп’ютері");
    await openApp(page);
    await openCard(page);
    await page.keyboard.press("Escape");
    await expect(page.locator("#details")).toBeHidden();
    await expect(page.locator("#carList li.mrow .row").first()).toBeFocused();
  });

  test("кнопка «Назад» браузера закриває картку, а не сайт", async ({ page }) => {
    await openApp(page);
    await openCard(page);
    await page.goBack();
    await expect(page.locator("#details")).toBeHidden();
    await expect(page).toHaveURL(/localhost:\d+\//);
    await expect(page.locator("#carList li.mrow").first()).toBeVisible();
  });

  test("посилання #car=… відкриває картку цієї версії", async ({ page }) => {
    await openApp(page);
    const id = await page.locator("#carList li.mrow .row").nth(1).getAttribute("data-edit");
    await page.goto("/#car=" + encodeURIComponent(id));
    await expect(page.locator("#details")).toBeVisible();
    await expect(page.locator('#details .cmpb')).toHaveAttribute("data-star", id);
    // closing a card opened from a link keeps the person on the site
    await closeBtn(page).click();
    await expect(page.locator("#details")).toBeHidden();
    await expect(page.locator("#tab-browse")).toHaveAttribute("aria-selected", "true");
  });

  test("посилання на неіснуюче авто просто відкриває каталог", async ({ page }) => {
    await openApp(page, { hash: "#car=nema-takoho-avto" });
    await expect(page.locator("#details")).toBeHidden();
  });

  test("«До порівняння» додає версію, повторне натискання прибирає", async ({ page }) => {
    await openApp(page);
    const dlg = await openCard(page);
    const btn = dlg.locator(".cmpb");
    const id = await btn.getAttribute("data-star");
    await btn.click();
    await expect(btn).toHaveAttribute("aria-pressed", "true");
    await expect(btn).toContainText("У порівнянні");
    await expect(page.locator("#tabCount")).toHaveText("1");
    await expect.poll(() => starredIds(page)).toEqual([id]);
    await btn.click();
    await expect(btn).toHaveAttribute("aria-pressed", "false");
    await expect.poll(() => starredIds(page)).toEqual([]);
  });

  test("«До порівняння» лишається на тому ж місці й тієї ж ширини після додавання, і картка не зсувається", async ({ page }) => {
    await openApp(page);
    const dlg = await openCard(page);
    const btn = dlg.locator(".cmpb");
    await expect(dlg.locator(".tocmp")).toBeHidden();
    // places inside the card, so the card sliding in or scrolling on click does not count as a move
    const places = () =>
      page.evaluate(() => {
        const d = document.querySelector("#details");
        const at = (el) => {
          const r = el.getBoundingClientRect();
          return { x: r.x, y: r.y - d.getBoundingClientRect().y + d.scrollTop, w: r.width, h: r.height };
        };
        return { btn: at(d.querySelector(".cmpb")), next: at(d.querySelector(".dtl > :not(.resrow)")) };
      });
    const before = await places();
    await btn.click();
    await expect(btn).toHaveAttribute("aria-pressed", "true");
    await expect(dlg.locator(".tocmp")).toBeVisible();
    const after = await places();
    for (const k of ["x", "y", "w", "h"]) expect(Math.abs(after.btn[k] - before.btn[k])).toBeLessThan(1);
    expect(Math.abs(after.next.y - before.next.y)).toBeLessThan(1);
  });

  test("«Поділитися» на комп’ютері копіює текст із вартістю й адресу цієї версії", async ({ page, context, browserName }) => {
    test.skip(browserName !== "chromium", "дозвіл на буфер обміну є лише в Chromium");
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await openApp(page);
    const dlg = await openCard(page);
    const id = await dlg.locator(".cmpb").getAttribute("data-star");
    const btn = dlg.locator("[data-share-car]");
    await expect(btn).toContainText("Поділитися");
    await btn.click();
    await expect(btn).toContainText("✓ Скопійовано");
    const txt = await page.evaluate(() => navigator.clipboard.readText());
    expect(txt).toContain("на рік");
    // the link is the model page with this version, so a messenger shows the model and its cost
    expect(txt).toMatch(new RegExp("/auto/[a-z0-9-]+/\\?car=" + encodeURIComponent(id).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "&s=car$"));
  });

  test("«Схожі авто» відкривають іншу модель у тій самій картці", async ({ page }) => {
    await openApp(page);
    await openCard(page, "Octavia");
    const sim = page.locator("#details .simlist .row").first();
    await sim.scrollIntoViewIfNeeded();
    const id = await sim.getAttribute("data-select");
    await sim.click();
    await expect(page.locator("#details .cmpb")).toHaveAttribute("data-star", id);
    await expect(title(page)).not.toContainText("Octavia");
  });

  test("ціна й «До порівняння» стоять над вибором версії, а вибір згорнутий", async ({ page }) => {
    await openApp(page);
    const dlg = await openCard(page, "Octavia");
    const price = await dlg.locator(".resrow").boundingBox();
    const pick = await dlg.locator(".vpicker").boundingBox();
    expect(price.y).toBeLessThan(pick.y);
    await expect(dlg.locator(".cmpb")).toBeInViewport();
    await expect(dlg.locator('details.vsel:has([data-pick="ver"])')).not.toHaveAttribute("open", "");
    await expect(dlg.locator('details.vsel:has([data-pick="ver"]) summary')).toContainText("Модифікація");
  });
});
