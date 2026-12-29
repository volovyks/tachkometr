// Comparison charts and the settings no other file touches: LPG kit, city/highway, home charging, night tariff.
import type { Page } from "@playwright/test";
import { test, expect, openApp, savedWith, goTab, money } from "./helpers.ts";

// the cost of the first car in the «Детально про кожне авто» table
const firstCost = async (page: Page) =>
  money(await page.locator("#starCmp table.cmp tbody tr:nth-child(2) td").nth(1).textContent());

test.describe("comparison charts", () => {
  test("«Скільки грошей забере авто»: a line and a label for every car, a hint on hover", async ({ page }) => {
    await openApp(page, { unfold: true, storage: savedWith(["octavia", "tesla3", "logan"]), hash: "#compare" });
    await expect(page.locator("#cumChart .ln")).toHaveCount(3);
    const legend = page.locator("#cumLegend li");
    await expect(legend).toHaveCount(3);
    await expect(legend.first()).toContainText("грн");
    const chart = page.locator("#cumChart");
    // scrolling hides the hint (js/ui/chart-tooltip.ts), so scroll first and wait for the scroll event to pass
    await chart.scrollIntoViewIfNeeded();
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const b = (await chart.boundingBox())!;
    await chart.click({ position: { x: b.width * 0.6, y: b.height * 0.5 } }); // a click: the same as a tap on a phone
    const tip = page.locator("#ctip");
    await expect(tip).toHaveClass(/show/);
    await expect(tip.locator(".tr")).toHaveCount(3);
  });

  test("«Скільки грошей забере авто»: axis labels in hryvnia fit inside the chart", async ({ page }) => {
    await openApp(page, { unfold: true, storage: savedWith(["octavia", "tesla3", "logan"]), hash: "#compare" });
    await expect(page.locator("#cumChart .grid text").first()).toContainText("грн");
    const lefts = await page.locator("#cumChart").evaluate((svg) => {
      const l = svg.getBoundingClientRect().left;
      return [...svg.querySelectorAll(".grid text")].map((t) => t.getBoundingClientRect().left - l);
    });
    expect(Math.min(...lefts), "a label starts left of the chart").toBeGreaterThanOrEqual(0);
  });

  test("spec profile: a large radar, labels and a small profile for every car", async ({ page }) => {
    await openApp(page, { storage: savedWith(["octavia", "tesla3"]), hash: "#compare" });
    await expect(page.locator("#radarBig")).not.toBeEmpty();
    await expect(page.locator("#radarLegend li")).not.toHaveCount(0);
    await expect(page.locator("#radarGrid svg")).toHaveCount(2);
  });

  test("comparison sections are folded, expand by the header, and the choice is remembered", async ({ page }) => {
    await openApp(page, { storage: savedWith(["octavia", "tesla3"]), hash: "#compare" });
    const tog = (k: string) => page.locator(`.ftog[data-fold="${k}"]`);
    // at first all three are folded; only the money shows a short line per car
    for (const k of ["radar", "cum", "star"]) await expect(tog(k)).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#radarBig")).toBeHidden();
    await expect(page.locator("#cumChart")).toBeHidden();
    await expect(page.locator("#starCmp")).toBeHidden();
    await expect(page.locator("#cumSum li")).toHaveCount(2);
    await expect(page.locator("#cumSum li").first()).toContainText("грн");
    // «?» in the header opens the explanation instead of expanding the section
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
    await expect(page.locator("#cumSum")).toBeHidden(); // expanded: the chart instead of the short list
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

  test("with no cars the charts are empty", async ({ page }) => {
    await openApp(page, { hash: "#compare" });
    await expect(page.locator("#cumChart .ln")).toHaveCount(0);
    await expect(page.locator("#radarGrid svg")).toHaveCount(0);
  });
});

test.describe("fuel and charging settings", () => {
  test("LPG kit «Поставлю» changes the cost of a petrol car", async ({ page }) => {
    await openApp(page, { storage: savedWith(["octavia"]), hash: "#compare" });
    const cost0 = await firstCost(page);
    await goTab(page, "settings");
    const put = page.locator('[data-setting="gbo"][data-value="2"]');
    await put.click();
    await expect(put).toHaveAttribute("aria-pressed", "true");
    await goTab(page, "compare");
    expect(await firstCost(page)).not.toBe(cost0);
  });

  test("more city driving makes fuel pricier", async ({ page }) => {
    await openApp(page, { storage: savedWith(["octavia"], { shared: { cityShare: 0 } }), hash: "#compare" });
    const highway = await firstCost(page);
    await goTab(page, "settings");
    await page.locator("#cityShare").fill("100");
    await goTab(page, "compare");
    expect(await firstCost(page)).toBeGreaterThan(highway);
  });

  test("EV: home charging and the night tariff make trips cheaper", async ({ page }) => {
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
