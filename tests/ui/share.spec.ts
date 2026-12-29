// "Поділитися підбіркою": the #compare=... link, the system share menu on a phone, opening someone else's selection and getting your own list back.
import type { Page } from "@playwright/test";
import { test, expect, openApp, savedWith, starredIds, pickCars } from "./helpers.ts";

// The clipboard and the system share menu are stubbed: the check sees exactly what the site passed to them.
async function stubShare(page: Page, { share, files = false }: { share: boolean; files?: boolean }) {
  await page.addInitScript(
    ({ share, files }) => {
      window.__copied = [];
      window.__shared = [];
      const clip = {
        writeText: (t: string) => {
          window.__copied.push(t);
          return Promise.resolve();
        },
        readText: () => Promise.resolve(window.__copied.at(-1) || "")
      };
      Object.defineProperty(navigator, "clipboard", { value: clip, configurable: true });
      if (share)
        Object.defineProperty(navigator, "share", {
          value: (d: ShareData) => {
            window.__shared.push(d);
            return Promise.resolve();
          },
          configurable: true
        });
      else Reflect.deleteProperty(Navigator.prototype, "share");
      if (files)
        Object.defineProperty(navigator, "canShare", { value: (d: ShareData) => !!(d && d.files), configurable: true });
      else Reflect.deleteProperty(Navigator.prototype, "canShare");
    },
    { share, files }
  );
}

test.describe("sharing a selection", () => {
  test("on a computer copies a link with all the comparison's cars", async ({ page, isMobile }) => {
    test.skip(isMobile, "on a phone it is the system menu, see the next check");
    const ids = pickCars(3);
    await stubShare(page, { share: false });
    await openApp(page, { storage: savedWith(ids), hash: "#compare" });
    const b = page.locator("#shareCmp");
    await expect(b).toBeVisible();
    await b.click();
    await expect(b.locator(".sl")).toContainText("✓ Скопійовано");
    const url = await page.evaluate(() => window.__copied.at(-1)!);
    expect(url).toMatch(/#compare=/);
    expect(decodeURIComponent(url.split("#compare=")[1]).split(",").sort()).toEqual([...ids].sort());
    // the label comes back
    await expect(b.locator(".sl")).toHaveText("Поділитися підбіркою", { timeout: 5000 });
  });

  test("on a phone without picture sharing the system menu gets the verdict and the link in one text", async ({
    page,
    isMobile
  }) => {
    test.skip(!isMobile, "touch screens only");
    const ids = pickCars(2);
    await stubShare(page, { share: true });
    await openApp(page, { storage: savedWith(ids), hash: "#compare" });
    await page.locator("#shareCmp").click();
    await expect.poll(() => page.evaluate(() => window.__shared.length)).toBe(1);
    const d = await page.evaluate(() => window.__shared[0]);
    // the link is in the text, not a separate url: Firefox on Android would send only the url
    expect(d.url).toBeUndefined();
    expect(d.text).toMatch(/#compare=/);
    expect(decodeURIComponent(d.text!.split("#compare=")[1]).split(",").sort()).toEqual([...ids].sort());
  });

  test("a selection link opens exactly these cars in the comparison", async ({ page }) => {
    const ids = pickCars(2);
    await openApp(page, { unfold: true, hash: "#compare=" + ids.join(","), tour: true });
    await expect(page.locator("#tab-compare")).toHaveAttribute("aria-selected", "true");
    await expect(page).toHaveURL(/#compare$/);
    await expect(page.locator("#starCmp table.cmp thead th:not(:first-child)")).toHaveCount(2);
    for (const id of ids) await expect(page.locator(`#starCmp [data-select="${id}"]`)).toBeVisible();
    // a first visit from a link is not covered by the tips
    await page.waitForTimeout(800); // the tips appear 350 ms after loading
    await expect(page.locator(".tour")).toHaveCount(0);
  });

  test("someone else's selection replaces your own list", async ({ page }) => {
    const [a, b, c, d] = pickCars(4);
    await openApp(page, { unfold: true, storage: savedWith([a, b]), hash: "#compare=" + [c, d].join(",") });
    await expect.poll(async () => (await starredIds(page)).sort()).toEqual([c, d].sort());
    await expect(page.locator(`#starCmp [data-select="${c}"]`)).toBeVisible();
  });

  test("unknown ids in the link are skipped", async ({ page }) => {
    const [a] = pickCars(1);
    await openApp(page, { hash: "#compare=" + a + ",nema-takoho-avto" });
    await expect(page.locator("#starCmp table.cmp thead th:not(:first-child)")).toHaveCount(1);
  });
});

test.describe("verdict and comparison picture", () => {
  test("above the ranking only the picture link, no text verdict", async ({ page, isMobile }) => {
    test.skip(isMobile, "a phone has no picture link: «Поділитися» sends the picture");
    const ids = pickCars(2);
    await openApp(page, { storage: savedWith(ids), hash: "#compare" });
    const v = page.locator("#cmpVerdict");
    await expect(v).toBeVisible();
    await expect(v.locator("[data-cmpimg]")).toBeVisible();
    await expect(v).not.toContainText(/обійдеться|обійдуться/);
  });

  test("with one car there is no verdict", async ({ page }) => {
    await openApp(page, { storage: savedWith(pickCars(1)), hash: "#compare" });
    await expect(page.locator("#rank .rrow")).toHaveCount(1);
    await expect(page.locator("#cmpVerdict")).toBeHidden();
  });

  test("on a phone «Поділитися» sends a picture, with the link in the text and the clipboard", async ({
    page,
    isMobile
  }) => {
    test.skip(!isMobile, "touch screens only");
    const ids = pickCars(2);
    await stubShare(page, { share: true, files: true });
    await openApp(page, { storage: savedWith(ids), hash: "#compare" });
    await page.locator("#shareCmp").click();
    await expect.poll(() => page.evaluate(() => window.__shared.length)).toBe(1);
    const d = await page.evaluate(() => {
      const x = window.__shared[0];
      return { text: x.text, n: x.files!.length, type: x.files![0].type, size: x.files![0].size };
    });
    expect(d.n).toBe(1);
    expect(d.type).toBe("image/png");
    expect(d.size).toBeGreaterThan(10000);
    expect(d.text).toMatch(/#compare=/);
    expect(await page.evaluate(() => window.__copied.at(-1))).toMatch(/#compare=/);
  });

  test("on a computer the picture downloads and the link is copied", async ({ page, isMobile }) => {
    test.skip(isMobile, "on a phone it is the system menu");
    await stubShare(page, { share: false });
    await openApp(page, { storage: savedWith(pickCars(2)), hash: "#compare" });
    const [dl] = await Promise.all([
      page.waitForEvent("download"),
      page.locator('#cmpVerdict [data-cmpimg="post"]').click()
    ]);
    expect(dl.suggestedFilename()).toBe("tachkometr-porivnyannya.png");
    expect(await page.evaluate(() => window.__copied.at(-1))).toMatch(/#compare=/);
  });
});

test("the shared pictures have the logo of the site", async ({ page }) => {
  await openApp(page);
  const greenDots = await page.evaluate(async () => {
    const files = performance.getEntriesByType("resource").map(({ name }) => name);
    const load = (path: string) => import(files.find((name) => name.includes(path))!);
    const [{ state }, { carPicture }] = await Promise.all([load("/js/store.js"), load("/pictures/car-picture.js")]);
    const { context } = carPicture(state.cars[0]);
    const { data } = context.getImageData(84, 60, 100, 100);
    const isLogoGreen = (i: number) => data[i] === 0x24 && data[i + 1] === 0x40 && data[i + 2] === 0x2f;
    return Array.from({ length: data.length / 4 }, (_, i) => i * 4).filter(isLogoGreen).length;
  });
  expect(greenDots).toBeGreaterThan(1000);
});
