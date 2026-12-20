// Installable app: manifest and icons, «Встановити застосунок» (Chrome's offer, the iPhone how-to),
// the offline copy (sw.js) and the notice of a new version.
"use strict";
const { test, expect, openApp } = require("./helpers");

const isIphone = (testInfo) => testInfo.project.name === "iphone";

// Chrome's install offer, as Chrome fires it when the site can be installed
function offerInstall() {
  const e = new Event("beforeinstallprompt", { cancelable: true });
  e.prompt = () => {
    window.__installPrompted = (window.__installPrompted || 0) + 1;
    return Promise.resolve();
  };
  e.userChoice = Promise.resolve({ outcome: "accepted", platform: "web" });
  window.dispatchEvent(e);
}

test.describe("застосунок", () => {
  test("manifest описує застосунок, і всі його іконки на місці", async ({ page, request }) => {
    await openApp(page);
    const href = await page.locator('link[rel="manifest"]').getAttribute("href");
    const res = await request.get("/" + href);
    expect(res.ok()).toBeTruthy();
    const m = await res.json();
    expect(m.short_name).toBe("ТачкоМетр");
    expect(m.display).toBe("standalone");
    expect(m.start_url).toBe("./");
    const sizes = m.icons.map((i) => i.sizes + " " + (i.purpose || "any"));
    expect(sizes).toEqual(expect.arrayContaining(["192x192 any", "512x512 any", "512x512 maskable"]));
    for (const i of m.icons) expect((await request.get("/" + i.src)).ok(), i.src).toBeTruthy();
  });

  test("на iPhone кнопка показує, як додати сайт на початковий екран", async ({ page }, testInfo) => {
    test.skip(!isIphone(testInfo), "лише iPhone: Chrome пропонує встановлення сам");
    await openApp(page);
    const btn = page.getByRole("button", { name: "Встановити застосунок" }).filter({ visible: true });
    await expect(btn).toHaveCount(1);
    await btn.click();
    const hint = page.locator("#installHint");
    await expect(hint).toBeVisible();
    await expect(hint.locator(".ios").first()).toBeVisible();
    await expect(hint).toContainText("На Початковий екран");
    await expect(hint.locator(".ff")).toBeHidden();
    await expect(btn).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Escape");
    await expect(hint).toBeHidden();
    await expect(btn).toBeFocused();
    // the same button closes it again, and so does a tap elsewhere
    await btn.click();
    await expect(hint).toBeVisible();
    await btn.click();
    await expect(hint).toBeHidden();
    await btn.click();
    await page.locator(".brand-txt h1").click(); // the logo is above the how-to, so the tap reaches it
    await expect(hint).toBeHidden();
  });

  test("у Safari 26 і 27 підказка каже, де сховано «Поширити», а в Chrome на iPhone — ні", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name !== "phone", "досить одного браузера з підміненим iPhone");
    const ios = (v, extra = "") =>
      `Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ${extra}Version/${v}.0 Mobile/15E148 Safari/604.1`;
    for (const [ua, line] of [
      [ios(27), "#instIos27"],
      [ios(26), "#instIos26"],
      [ios(18), null],
      [ios(27, "CriOS/143.0.0.0 "), null],
    ]) {
      const ctx = await browser.newContext({ ...testInfo.project.use, userAgent: ua });
      const page = await ctx.newPage();
      await openApp(page);
      await page.getByRole("button", { name: "Встановити застосунок" }).filter({ visible: true }).click();
      const hint = page.locator("#installHint");
      await expect(hint).toContainText("На Початковий екран");
      for (const id of ["#instIos27", "#instIos26"])
        if (id === line) await expect(hint.locator(id), ua).toBeVisible();
        else await expect(hint.locator(id), ua).toBeHidden();
      await ctx.close();
    }
  });

  test("у Firefox на Android кнопка показує, як додати сайт на головний екран", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name !== "phone", "досить одного браузера з підміненим Firefox");
    const ctx = await browser.newContext({ ...testInfo.project.use, userAgent: "Mozilla/5.0 (Android 15; Mobile; rv:146.0) Gecko/146.0 Firefox/146.0" });
    const page = await ctx.newPage();
    await openApp(page);
    const btn = page.getByRole("button", { name: "Встановити застосунок" }).filter({ visible: true });
    await btn.click();
    const hint = page.locator("#installHint");
    await expect(hint.locator(".ff")).toBeVisible();
    await expect(hint.locator(".ff")).toContainText("«Більше» → «Додати на головний екран»");
    await expect(hint.locator(".ios").first()).toBeHidden();
    await ctx.close();
  });

  test("на телефоні пропонує встановити з другого відкриття, а далі кожне десяте", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name !== "phone", "лише телефон");
    const ctx = await browser.newContext({ ...testInfo.project.use, userAgent: "Mozilla/5.0 (Android 15; Mobile; rv:146.0) Gecko/146.0 Firefox/146.0" });
    const page = await ctx.newPage();
    await openApp(page);
    await page.evaluate(() => window.__TM_INSTALL_NUDGE__());
    await expect(page.locator("#instnote")).toHaveCount(0); // the first visit: not yet
    await page.evaluate(() => {
      sessionStorage.removeItem("tm-visit"); // as if the site were opened again another day
    });
    await page.reload();
    await expect(page.locator("#coverage")).toContainText("У каталозі", { timeout: 20_000 });
    await page.evaluate(() => window.__TM_INSTALL_NUDGE__());
    const note = page.locator("#instnote");
    await expect(note).toBeVisible();
    await expect(note).toContainText("Встановити ТачкоМетр на телефон?");
    await note.getByRole("button", { name: "Встановити" }).click();
    await expect(note).toBeHidden();
    await expect(page.locator("#installHint")).toBeVisible();
    // not on the next visit
    await page.evaluate(() => sessionStorage.removeItem("tm-visit"));
    await page.reload();
    await expect(page.locator("#coverage")).toContainText("У каталозі", { timeout: 20_000 });
    await page.evaluate(() => window.__TM_INSTALL_NUDGE__());
    await expect(page.locator("#instnote")).toHaveCount(0);
    // but again ten visits after the last ask (the 2nd → the 12th)
    await page.evaluate(() => {
      localStorage.setItem("car-true-cost-v4-visits", "11");
      sessionStorage.removeItem("tm-visit");
    });
    await page.reload();
    await expect(page.locator("#coverage")).toContainText("У каталозі", { timeout: 20_000 });
    await page.evaluate(() => window.__TM_INSTALL_NUDGE__());
    await expect(page.locator("#instnote")).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("car-true-cost-v4-instnudge"))).toBe("12");
    await ctx.close();
  });

  test("у Chrome кнопка з’являється, лише коли браузер пропонує встановлення, і відкриває його вікно", async ({ page }, testInfo) => {
    test.skip(isIphone(testInfo), "на iPhone немає пропозиції встановлення");
    await openApp(page);
    const btn = page.getByRole("button", { name: "Встановити застосунок" }).filter({ visible: true });
    await expect(btn).toHaveCount(0);
    await page.evaluate(offerInstall);
    await expect(btn).toHaveCount(1);
    await btn.click();
    expect(await page.evaluate(() => window.__installPrompted)).toBe(1);
    await expect(btn).toHaveCount(0);
    await expect(page.locator("#installHint")).toBeHidden();
  });

  test("коли сайт оновився, відкрита сторінка пропонує оновитися", async ({ page }) => {
    await openApp(page);
    const html = await (await page.request.get("/")).text();
    // nothing changed: no notice
    await page.evaluate(() => window.__TM_CHECK_UPDATE__());
    await page.waitForTimeout(500);
    await expect(page.locator("#updnote")).toHaveCount(0);
    // a new app.js on the server
    await page.route(/\/$/, (r) => r.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: html.replace(/app\.js\?v=[0-9a-f]+/, "app.js?v=0000beef") }));
    await page.evaluate(() => window.__TM_CHECK_UPDATE__());
    const note = page.locator("#updnote");
    await expect(note).toBeVisible();
    await expect(note).toContainText("Вийшла нова версія");
    await expect(note.getByRole("button", { name: "Оновити" })).toBeVisible();
    await note.getByRole("button", { name: "Закрити" }).click();
    await expect(note).toBeHidden();
  });
});

test.describe("без інтернету", () => {
  test.use({ serviceWorkers: "allow" });

  test("після першого відкриття сайт працює без інтернету", async ({ page, context }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "офлайн-копію досить перевірити в одному браузері");
    await openApp(page);
    await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 20_000 });
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator("#coverage")).toContainText("У каталозі", { timeout: 20_000 });
    await expect(page.locator("#carList li.mrow").first()).toBeVisible();
    await expect(page.locator("#dataStatus")).toBeHidden();
    await context.setOffline(false);
  });
});
