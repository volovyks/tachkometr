// Counting shares: links carry ?s=share / ?s=car, the visit from such a link sends a "fromshare/…" event and drops the tag
// from the address; a link that was actually sent or copied sends "shared/…". The counter (GoatCounter) is stubbed.
import type { Page } from "@playwright/test";
import { test, expect, openApp, savedWith, pickCars } from "./helpers.ts";

// late: the counter object exists but its script is still loading, as on a slow phone
async function stubCounter(page: Page, { late = false, share = false } = {}) {
  // the counter script answers 1.5 s late, long after the app has started
  await page.route("**/gc-stub.js", async (r) => {
    await new Promise((ok) => setTimeout(ok, 1500));
    await r.fulfill({
      contentType: "text/javascript",
      body: "window.goatcounter.count = function (v) { window.__gc.push(v); };"
    });
  });
  await page.addInitScript(
    ({ late, share }) => {
      window.__gc = [];
      window.goatcounter = late ? {} : { count: (v) => window.__gc.push(v) };
      if (late)
        // as index.html does on the public site: the script tag is on the page before js/main.ts, a module, starts
        document.addEventListener(
          "readystatechange",
          () => {
            const s = document.createElement("script");
            s.async = true;
            s.src = "/gc-stub.js";
            s.setAttribute("data-goatcounter", "stub");
            document.body.appendChild(s);
          },
          { once: true }
        );
      window.__copied = [];
      window.__shared = [];
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: (t: string) => (window.__copied.push(t), Promise.resolve()) },
        configurable: true
      });
      if (share)
        Object.defineProperty(navigator, "share", {
          value: (d: ShareData) => (window.__shared.push(d), Promise.resolve()),
          configurable: true
        });
      else Reflect.deleteProperty(Navigator.prototype, "share");
    },
    { late, share }
  );
}
const events = (page: Page) => page.evaluate(() => window.__gc.filter((v) => v.event).map((v) => v.path));

test.describe("share counting", () => {
  test("a selection link has ?s=share, and copying is counted", async ({ page, isMobile }) => {
    test.skip(isMobile, "on a phone it is the system menu, see the next check");
    const ids = pickCars(2);
    await stubCounter(page);
    await openApp(page, { storage: savedWith(ids), hash: "#compare" });
    await page.locator("#shareCmp").click();
    await expect.poll(() => page.evaluate(() => window.__copied.at(-1))).toMatch(/\/\?s=share#compare=/);
    await expect.poll(() => events(page)).toEqual(["share/compare", "shared/compare-copy"]);
  });

  test("on a phone only what is sent through the menu is counted", async ({ page, isMobile }) => {
    test.skip(!isMobile, "touch screens only");
    await stubCounter(page, { share: true });
    await openApp(page, { storage: savedWith(pickCars(2)), hash: "#compare" });
    await page.locator("#shareCmp").click();
    await expect.poll(() => events(page)).toEqual(["share/compare", "shared/compare-app"]);
    expect((await page.evaluate(() => window.__shared[0])).text).toMatch(/\?s=share#compare=/);
  });

  test("a visit from a link is counted once, the mark leaves the address", async ({ page }) => {
    const ids = pickCars(2);
    await stubCounter(page, { late: true });
    await openApp(page, { hash: "?s=share#compare=" + ids.join(",") });
    await expect(page).toHaveURL(/\/#compare$/);
    // the counter arrives 1.5 s later: the event waited for it
    await expect.poll(() => events(page), { timeout: 5000 }).toEqual(["fromshare/compare"]);
    await page.reload();
    await expect(page.locator("#coverage")).toContainText("У каталозі");
    await page.waitForTimeout(2000);
    expect(await events(page)).toEqual([]);
  });

  test("a car link: ?s=car and an event on opening", async ({ page }) => {
    const [id] = pickCars(1);
    await stubCounter(page);
    await openApp(page, { hash: "?s=car#car=" + id });
    await expect(page.locator("#details")).toBeVisible();
    await expect.poll(() => events(page)).toContainEqual("fromshare/car/" + id);
    expect(page.url()).not.toContain("s=car");
    // «Поділитися» in the card: the text carries the model page with the tag (the page counts the visit)
    await page.locator("#details [data-share-car]").click();
    await expect
      .poll(() => page.evaluate(() => window.__copied.join(" ")))
      .toMatch(/\/auto\/[a-z0-9-]+\/\?car=[^ ]+&s=car/);
    await expect.poll(() => events(page)).toContainEqual("shared/car-copy/" + id);
    // the press carries the id in the path too, like the copy: one row per car in GoatCounter
    expect(await events(page)).toContainEqual("share/car/" + id);
  });

  test("an ordinary visit without a mark counts nothing", async ({ page }) => {
    await stubCounter(page);
    await openApp(page, { hash: "#compare=" + pickCars(2).join(",") });
    await page.waitForTimeout(500);
    expect((await events(page)).filter((p) => /share/.test(p))).toEqual([]);
  });
});
