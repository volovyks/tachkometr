// Installable app: manifest and icons, «Встановити застосунок» (Chrome's offer, the iPhone how-to),
// the offline copy (sw.js) and the notice of a new version.
import type { TestInfo } from "@playwright/test";
import { test, expect, openApp } from "./helpers.ts";

const isIphone = (testInfo: TestInfo) => testInfo.project.name === "iphone";

interface Manifest {
  short_name: string;
  display: string;
  start_url: string;
  icons: { src: string; sizes: string; purpose?: string }[];
}

// Chrome's install offer, as Chrome fires it when the site can be installed
function offerInstall() {
  const e = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
    prompt() {
      window.__installPrompted = (window.__installPrompted || 0) + 1;
      return Promise.resolve();
    },
    userChoice: Promise.resolve({ outcome: "accepted", platform: "web" })
  });
  window.dispatchEvent(e);
}

test.describe("installable app", () => {
  test("the manifest describes the app, and all its icons are in place", async ({ page, request }) => {
    await openApp(page);
    const href = await page.locator('link[rel="manifest"]').getAttribute("href");
    const res = await request.get("/" + href);
    expect(res.ok()).toBeTruthy();
    const m: Manifest = await res.json();
    expect(m.short_name).toBe("ТачкоМетр");
    expect(m.display).toBe("standalone");
    expect(m.start_url).toBe("./");
    const sizes = m.icons.map((i) => i.sizes + " " + (i.purpose || "any"));
    expect(sizes).toEqual(expect.arrayContaining(["192x192 any", "512x512 any", "512x512 maskable"]));
    for (const i of m.icons) expect((await request.get("/" + i.src)).ok(), i.src).toBeTruthy();
  });

  test("on iPhone the button shows how to add the site to the Home Screen", async ({ page }, testInfo) => {
    test.skip(!isIphone(testInfo), "iPhone only: Chrome offers installation itself");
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

  test("in Safari 26 and 27 the hint says where «Поширити» is hidden, in Chrome on iPhone it does not", async ({
    browser
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone", "one browser with a faked iPhone is enough");
    const ios = (v: number, extra = "") =>
      `Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ${extra}Version/${v}.0 Mobile/15E148 Safari/604.1`;
    for (const [ua, line] of [
      [ios(27), "#instIos27"],
      [ios(26), "#instIos26"],
      [ios(18), null],
      [ios(27, "CriOS/143.0.0.0 "), null]
    ] as const) {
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

  test("in Firefox on Android the button shows how to add the site to the home screen", async ({
    browser
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone", "one browser with a faked Firefox is enough");
    const ctx = await browser.newContext({
      ...testInfo.project.use,
      userAgent: "Mozilla/5.0 (Android 15; Mobile; rv:146.0) Gecko/146.0 Firefox/146.0"
    });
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

  test("in Chrome the button appears only when the browser offers installation, and opens its dialog", async ({
    page
  }, testInfo) => {
    test.skip(isIphone(testInfo), "iPhone has no install offer");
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
});

test.describe("offline", () => {
  test.use({ serviceWorkers: "allow" });

  test("after the first visit the site works offline", async ({ page, context }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "checking the offline copy in one browser is enough");
    await openApp(page);
    await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, {
      timeout: 20_000
    });
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator("#coverage")).toContainText("У каталозі", { timeout: 20_000 });
    await expect(page.locator("#carList li.mrow").first()).toBeVisible();
    await expect(page.locator("#restList .loaderr")).toHaveCount(0);
    await context.setOffline(false);
  });
});
