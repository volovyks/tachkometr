// General: tabs and address, logo, screen width, fallback paths for loading data.
import { test, expect, openApp, goTab, expectNoSideScroll, pickCars, savedWith } from "./helpers.ts";

test.describe("tabs and address", () => {
  test("every tab has its own address, and it opens from a link", async ({ page }) => {
    await openApp(page);
    for (const t of ["compare", "settings", "browse"]) {
      await goTab(page, t);
      await expect(page).toHaveURL(new RegExp("#" + t + "$"));
      await expect(page.locator("#tab-" + t)).toHaveAttribute("aria-selected", "true");
    }
    await page.goto("/#settings");
    await expect(page.locator("#pane-settings")).toBeVisible();
    await expect(page.locator("#pane-browse")).toBeHidden();
  });

  test("the logo returns to the catalog and closes the card", async ({ page }) => {
    await openApp(page);
    await page.locator("#carList li.mrow .row").first().click();
    await expect(page.locator("#details")).toBeVisible();
    await page.keyboard.press("Escape");
    await goTab(page, "settings");
    await page.locator(".brand-home").click();
    await expect(page.locator("#tab-browse")).toHaveAttribute("aria-selected", "true");
  });

  test("no tab is wider than the screen", async ({ page }) => {
    await openApp(page, { storage: savedWith(pickCars(4)) });
    for (const t of ["browse", "compare", "settings"]) {
      await goTab(page, t);
      await expectNoSideScroll(page);
    }
  });
});

test.describe("data loading", () => {
  test("if cars.min.json is unavailable, the site takes cars.csv", async ({ page }) => {
    await page.route("**/cars.min.json", (r) => r.fulfill({ status: 404, body: "" }));
    await openApp(page);
    await expect(page.locator("#restList .loaderr")).toHaveCount(0);
    await expect(page.locator("#carList li.mrow").first()).toBeVisible();
  });

  // without the usual settings every sum would be wrong, so they are needed as much as the cars
  for (const [what, file] of [
    ["the car table", /cars\.(min\.json|csv)/],
    ["the usual settings", /defaults\.json/]
  ])
    test(`if ${what} did not load, the site explains what happened`, async ({ page }) => {
      await page.route(file, (r) => r.fulfill({ status: 503, body: "" }));
      await openApp(page, { wait: "none" });
      // catalog and comparison both say the same and offer one action (docs/ux.md, section 6)
      const err = page.locator("#restList .loaderr");
      await expect(err).toContainText("Не вдалося завантажити таблицю авто");
      await expect(err.getByRole("button", { name: "Спробувати ще раз" })).toBeVisible();
      await expect(page.locator("#pane-compare .loaderr")).toContainText("Не вдалося завантажити таблицю авто");
    });
});

test.describe("a mix of old and new files, as during a deploy", () => {
  // the code asks a module for a name that its old version does not have, so the browser starts none of it
  const OLD_MODULE = { contentType: "text/javascript", body: "export const old = 1;" };
  const MODULE = /js\/logic\/cost\.js/;

  test("is replaced by the new files without the visitor noticing", async ({ page, pageErrors }) => {
    let requests = 0;
    await page.route(MODULE, (r) => (++requests === 1 ? r.fulfill(OLD_MODULE) : r.continue()));
    await openApp(page);
    await expect(page.locator("#carList li.mrow").first()).toBeVisible();
    expect(requests).toBeGreaterThan(1);
    pageErrors.length = 0; // of the first, mixed page
  });

  test("that stays is explained, with one reload and not an endless row of them", async ({ page, pageErrors }) => {
    let opened = 0;
    page.on("request", (request) => {
      if (request.isNavigationRequest()) opened++;
    });
    await page.route(MODULE, (r) => r.fulfill(OLD_MODULE));
    await openApp(page, { wait: "none" });
    const failure = page.locator("#restList .loaderr");
    await expect(failure).toContainText("Не вдалося завантажити таблицю авто");
    await expect(page.locator("#restList .skel")).toBeHidden();
    expect(opened).toBe(2);
    // the site is whole again: the button brings it back
    await page.unroute(MODULE);
    await failure.getByRole("button", { name: "Спробувати ще раз" }).click();
    await expect(page.locator("#carList li.mrow").first()).toBeVisible();
    pageErrors.length = 0; // of the mixed pages; a page that reloads may not get to report its own
  });
});

test("nothing flashes on a press: no browser highlight, no hover styles without a mouse", async ({ page }) => {
  await openApp(page);
  const problems = await page.evaluate(() => {
    const flashing = [...document.querySelectorAll("a, button, summary, input, select, label")].filter(
      (element) =>
        (getComputedStyle(element).getPropertyValue("-webkit-tap-highlight-color") || "rgba(0, 0, 0, 0)") !==
        "rgba(0, 0, 0, 0)"
    );
    const hoverRules = (rules: CSSRuleList): string[] =>
      [...rules].flatMap((rule) => {
        if (rule instanceof CSSMediaRule && rule.media.mediaText.includes("hover: hover")) return [];
        if (rule instanceof CSSStyleRule && rule.selectorText.includes(":hover")) return [rule.selectorText];
        return rule instanceof CSSGroupingRule || rule instanceof CSSStyleRule ? hoverRules(rule.cssRules) : [];
      });
    const own = [...document.styleSheets].filter(({ href }) => !href || href.startsWith(location.origin));
    return [
      ...flashing.map((element) => element.outerHTML.slice(0, 80)),
      ...own.flatMap((s) => hoverRules(s.cssRules))
    ];
  });
  expect(problems).toEqual([]);
});

test("a pressed row is seen as pressed, then its card opens", async ({ page }) => {
  await openApp(page);
  const row = page.locator("#carList li.mrow .row").first();
  const isPressed = await row.evaluate((element: HTMLElement) => {
    element.click();
    return element.classList.contains("pressed") && !document.querySelector<HTMLDialogElement>("#details")!.open;
  });
  expect(isPressed).toBe(true);
  await expect(page.locator("#details")).toBeVisible();
  await expect(page.locator(".pressed")).toHaveCount(0);
});
