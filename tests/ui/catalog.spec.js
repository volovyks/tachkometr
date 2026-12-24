// Catalog: loading, search, filters, sorting, "Показати ще".
import {
  test,
  expect,
  openApp,
  showFilters,
  hideFilters,
  expectNoSideScroll,
  isPhone,
  saved,
  savedWith,
  pickCars
} from "./helpers.js";

const rows = (page) => page.locator("#carList li.mrow");
const restCount = (page) => page.locator("#restCount");
/** "12 з 940 моделей · 345 версій" -> {shown:12, all:940, versions:345} */
async function counts(page) {
  const t = (await restCount(page).textContent()).replace(/\s/g, " ").replace(/(\d) (?=\d)/g, "$1");
  const m = /^(\d+)(?: з (\d+))? \S+ · (\d+)/.exec(t);
  expect(m, "unclear counter: " + t).toBeTruthy();
  return { shown: +m[1], all: +(m[2] || m[1]), versions: +m[3] };
}

test.describe("catalog", () => {
  test("a search typed while the cars are still loading is applied", async ({ page }) => {
    let answer;
    const typed = new Promise((resolve) => {
      answer = resolve;
    });
    await page.route("**/cars.min.json", async (route) => {
      await typed;
      await route.continue();
    });
    await openApp(page, { wait: "none" });
    await page.locator("#q").fill("Octavia");
    answer();
    await expect(rows(page).first()).toContainText("Octavia");
  });

  test("opens with a list of models and no errors", async ({ page }) => {
    await openApp(page);
    await expect(page.locator("#tab-browse")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#restList .loaderr")).toHaveCount(0);
    const c = await counts(page);
    expect(c.all).toBeGreaterThan(500);
    expect(c.versions).toBeGreaterThan(c.all);
    expect(await rows(page).count()).toBeGreaterThanOrEqual(20);
    // every row has a name, years and cost per year
    const first = rows(page).first();
    await expect(first.locator(".nm")).not.toBeEmpty();
    await expect(first.locator(".yr")).toHaveText(/\d{4}/);
    await expect(first.locator(".price")).toContainText("грн");
    await expectNoSideScroll(page);
  });

  test("search by name finds the model and clears with the cross", async ({ page }) => {
    await openApp(page);
    const before = await counts(page);
    await page.locator("#q").fill("octavia");
    await expect(page.locator("#qx")).toBeVisible();
    await expect.poll(async () => (await counts(page)).shown).toBeLessThan(before.shown);
    await expect(rows(page).first()).toContainText("Octavia");
    for (const t of await rows(page).locator(".nm").allTextContents()) expect(t.toLowerCase()).toContain("octavia");
    await page.locator("#qx").click();
    await expect(page.locator("#q")).toHaveValue("");
    await expect(page.locator("#qx")).toBeHidden();
    await expect.poll(async () => (await counts(page)).shown).toBe(before.shown);
  });

  test("«До порівняння» under the starred cars opens «Порівняння»; with fewer than two there is no button", async ({
    page
  }) => {
    const ids = pickCars(2);
    await openApp(page, { storage: savedWith(ids) });
    const go = page.locator("#carList .picked .lgo");
    await expect(go).toHaveText("До порівняння");
    // right after the starred versions
    const kinds = await page
      .locator("#restList")
      .evaluate((r) =>
        [...r.querySelectorAll(".picked h3, .picked li, .picked .lgo")].map((x) =>
          x.matches(".lgo") ? "go" : x.matches("h3") ? "title" : "car"
        )
      );
    await expect(page.locator("#carList li.mrow .mst use").first()).toHaveAttribute("href", "#i-scales");
    // and it is not cut off by the end of its line
    const [mark, line] = await page
      .locator("#carList li.mrow .mst")
      .first()
      .evaluate((e) => [e.getBoundingClientRect().right, e.closest(".nm").getBoundingClientRect().right]);
    expect(mark).toBeLessThanOrEqual(line);
    expect(kinds).toEqual(["title", "car", "car", "go"]);
    await expectNoSideScroll(page);
    await go.click();
    await expect(page.locator("#tab-compare")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#pane-compare")).toBeVisible();
    await page.goBack();
    await expect(page.locator("#tab-browse")).toHaveAttribute("aria-selected", "true");
    // ✕ is at the right end of the row, after the price, and there is no star to press
    const row = page.locator("#carList li.starred").first();
    const [px, xx] = [await row.locator(".price").boundingBox(), await row.locator(".rmx").boundingBox()];
    expect(xx.x).toBeGreaterThanOrEqual(px.x + px.width - 1);
    expect(Math.min(xx.width, xx.height)).toBeGreaterThanOrEqual(32);
    // one car left: nothing to compare, the list itself stays in order
    await page.locator(`#carList .rmx[data-star="${ids[0]}"]`).first().click();
    await expect(go).toHaveCount(0);
    await expect(page.locator("#carList .picked li")).toHaveCount(1);
    await expect(page.locator("#carList .picked h3")).toHaveText("У порівнянні1");
    await page.locator(`#carList .rmx[data-star="${ids[1]}"]`).first().click();
    await expect(go).toHaveCount(0);
  });

  test("starred cars and «До порівняння» stay at the top whatever the search and the filters", async ({ page }) => {
    const ids = pickCars(2);
    await openApp(page, { storage: savedWith(ids) });
    const top = page.locator("#carList li.starred");
    const seps = page.locator("#carList li.lsep");
    await expect(seps).toHaveCount(0);
    await page.locator("#q").fill("bmw x5");
    await expect(rows(page).first()).toContainText("X5");
    await expect(top).toHaveCount(2);
    await expect(page.locator("#carList .picked .lgo")).toBeVisible();
    await expect(seps.last()).toHaveText("Знайдені моделі");
    // nothing found: the starred cars stay, the explanation comes below them
    await page.locator("#q").fill("zzzqqq");
    await expect(page.locator("#restList .lempty")).toContainText("Немає авто за запитом «zzzqqq»");
    await expect(rows(page)).toHaveCount(0);
    await expect(top).toHaveCount(2);
    await page.locator("#qx").click();
    // a filter none of them fits: Octavia and Corolla are not SUVs
    await showFilters(page);
    await page.locator('#bodyFilter button[data-f="body"][data-v="suv"]').click();
    await hideFilters(page);
    await expect(seps.last()).toHaveText("Знайдені моделі");
    await expect(top).toHaveCount(2);
  });

  test("a search with no results explains that nothing was found", async ({ page }) => {
    await openApp(page);
    await page.locator("#q").fill("zzzqqq");
    await expect(page.locator("#restList")).toContainText("Немає авто за запитом «zzzqqq»");
    await expect(rows(page)).toHaveCount(0);
  });

  test("a search written like the filters finds what the filters find: «кросовери до 6 с»", async ({ page }) => {
    await openApp(page);
    await showFilters(page);
    await page.locator('#bodyFilter button[data-f="body"][data-v="suv"]').click();
    // «до 5 с» and «5–6 с»
    for (const band of [0, 1]) await page.locator(`#accFilter button[data-f="acc"][data-v="${band}"]`).click();
    await hideFilters(page);
    const byChips = await counts(page);
    expect(byChips.shown).toBeGreaterThan(20);
    await page.locator("[data-freset]:visible").first().click();
    await expect.poll(async () => (await counts(page)).shown).toBeGreaterThan(byChips.shown);
    for (const q of ["кросовери до 6 с", "кросовер до 6с", "кросовери 0-100 до 6 сек"]) {
      await page.locator("#q").fill(q);
      await expect.poll(async () => counts(page), q).toEqual(byChips);
    }
    await page.locator("#q").fill("stelvio до 6 с");
    await expect(rows(page).first()).toContainText("Stelvio");
    // a bare year or a number without a currency is not a price
    await page.locator("#q").fill("octavia до 2020");
    await expect(rows(page).first()).toContainText("Octavia");
  });

  test("fuel filter: the number on the button matches the list", async ({ page }) => {
    await openApp(page);
    await showFilters(page);
    const ev = page.locator('#fuelFilter button[data-f="fuel"][data-v="ev"]');
    const n =
      Number((await ev.locator("small, .n, span").last().textContent()).replace(/\D/g, "")) ||
      Number((await ev.textContent()).replace(/\D/g, ""));
    expect(n).toBeGreaterThan(0);
    await ev.click();
    await expect(ev).toHaveAttribute("aria-pressed", "true");
    await hideFilters(page);
    await expect.poll(async () => (await counts(page)).shown).toBe(n);
    for (const t of (await rows(page).locator(".meta").allTextContents()).slice(0, 15)) expect(t).toMatch(/Електро/i);
    // the filter is remembered
    await expect.poll(async () => (await saved(page))?.filter?.fuel).toEqual(["ev"]);
    await page.reload();
    await expect(rows(page).first()).toBeVisible();
    expect((await counts(page)).shown).toBe(n);
  });

  test("several filters narrow the list, «Скинути» brings everything back", async ({ page }) => {
    await openApp(page);
    const all = await counts(page);
    // price chips stand under the search box, outside the filter sheet
    await page.locator('#priceFilter button[data-f="price"]:not([data-v="all"])').first().click();
    await expect.poll(async () => (await counts(page)).shown).toBeLessThan(all.shown);
    await showFilters(page);
    await page.locator('#bodyFilter button[data-f="body"]:not([data-v="all"])').first().click();
    // the badge on «Фільтри» counts only what is inside the sheet
    if (isPhone(page)) await expect(page.locator("#fbtnN")).toHaveText("1");
    else await expect(page.locator("#filterCount")).toContainText(/\d/);
    await hideFilters(page);
    const narrowed = await counts(page);
    expect(narrowed.shown).toBeLessThan(all.shown);
    await showFilters(page);
    await page.locator("[data-freset]:visible").first().click();
    await hideFilters(page);
    await expect.poll(async () => (await counts(page)).shown).toBe(all.shown);
  });

  test("«Усі» in a filter group clears the choice in that group", async ({ page }) => {
    await openApp(page);
    await showFilters(page);
    const chips = page.locator('#fuelFilter button[data-f="fuel"]:not([data-v="all"])');
    await chips.nth(0).click();
    await chips.nth(1).click();
    await expect(page.locator('#fuelFilter button[aria-pressed="true"]:not([data-v="all"])')).toHaveCount(2);
    await page.locator('#fuelFilter button[data-v="all"]').click();
    await expect(page.locator('#fuelFilter button[aria-pressed="true"]:not([data-v="all"])')).toHaveCount(0);
  });

  test("sorting by price puts cheaper ones on top", async ({ page }) => {
    await openApp(page);
    await page.locator("#bsort").selectOption("value");
    await expect
      .poll(async () => {
        // the row shows the purchase price first (then, smaller, the cost per year)
        const prices = await rows(page)
          .locator(".price")
          .evaluateAll((els) => els.slice(0, 10).map((e) => Number(e.firstChild.textContent.replace(/[^\d]/g, ""))));
        return prices.length >= 5 && prices[0] > 0 && prices.every((p, i) => i === 0 || p >= prices[i - 1]);
      })
      .toBe(true);
  });

  test("«Показати ще» adds models to the list", async ({ page }) => {
    await openApp(page);
    const n0 = await rows(page).count();
    await page.locator("#showMore").click();
    await expect.poll(() => rows(page).count()).toBeGreaterThan(n0);
  });
});

test("the rows stand on the left line of the heading, and an opened car leaves no box in the list", async ({
  page
}) => {
  await openApp(page);
  const row = page.locator("#restList li.mrow .row").first();
  await row.click();
  await expect(page.locator("#details")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#details")).toBeHidden();
  const left = async (locator) => (await locator.boundingBox()).x;
  const line = await left(page.locator("#restHead"));
  await expect.poll(() => left(row.locator(".meta"))).toBeCloseTo(line, 0); // the row comes back from the press
  await expect(row).toHaveCSS("box-shadow", "none");
});

test("a model row is two lines, and the list starts in the top half of the screen", async ({ page }) => {
  await openApp(page);
  const rows = page.locator("#carList li.mrow");
  await expect(rows.first()).toBeVisible();
  const h = await rows.first().evaluate((e) => e.getBoundingClientRect().height);
  expect(h, "row height").toBeLessThan(70);
  // screens differ in height (iPhone 13 has 664 px, Pixel 7 839 px), so the check is where the list starts, not how many rows fit
  const top = await rows.first().evaluate((e) => e.getBoundingClientRect().top);
  if (isPhone(page)) expect(top, "where the list starts").toBeLessThan(420);
  // years moved to the second line, and the count text still names the versions for screen readers
  await expect(rows.first().locator(".meta .yrm")).toBeVisible();
  await expect(page.locator("#restCount")).toContainText("верс");
});

test("search stays at the top while scrolling a long list", async ({ page }) => {
  await openApp(page);
  await expect(page.locator("#carList li.mrow").first()).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 2500));
  await expect(page.locator("#q")).toBeInViewport();
  const top = await page.locator("#q").evaluate((e) => e.getBoundingClientRect().top);
  expect(top, "search field near the top of the screen").toBeLessThan(140);
});

test("«Скинути фільтри» is visible next to the search, after scrolling the list too", async ({ page }) => {
  await openApp(page);
  const reset = page.locator(".bside .freset");
  await expect(reset).toBeHidden();
  await page.locator("#priceFilter button").nth(1).click();
  await expect(reset).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 1500));
  await expect(reset).toBeInViewport();
  await reset.click();
  await expect(reset).toBeHidden();
  await expect(page.locator("#priceFilter button").nth(1)).toHaveAttribute("aria-pressed", "false");
});

test("filters by the model year and «до 5 с»: only such versions, also in the card", async ({ page }) => {
  await openApp(page);
  const all = (await counts(page)).shown;
  await showFilters(page);
  await expect(page.locator("#yearFilter button")).toHaveText([
    /^Усі/,
    /^до 2010/,
    /^2010–2014/,
    /^2015–2019/,
    /^2020–2022/,
    /^від 2023/
  ]);
  await page.locator('#yearFilter button[data-v="4"]').click();
  await expect(page.locator("#accFilter button").nth(1)).toContainText("до 5 с");
  await page.locator('#accFilter button[data-v="0"]').click();
  await hideFilters(page);
  await expect.poll(async () => (await counts(page)).shown).toBeLessThan(all / 4);
  await rows(page).first().locator(".row").click();
  await expect(page.locator("#details")).toBeVisible();
  const year = Number((await page.locator("#dtTitle .nmtext").textContent()).match(/\d{4}$/)[0]);
  expect(year).toBeGreaterThanOrEqual(2023);
  const seconds = await page.locator("#details .specs li", { hasText: "0–100" }).locator("strong").textContent();
  expect(parseFloat(seconds.replace(",", "."))).toBeLessThan(5);
});

test("«до 6 с» saved before there was «до 5 с» still means up to 6 seconds", async ({ page }) => {
  const storage = savedWith(pickCars(1), { fmt: 13, filter: { acc: ["0", "2"] } });
  await openApp(page, { storage });
  await expect.poll(async () => (await saved(page)).filter.acc).toEqual(["0", "1", "3"]);
});

test("the list says what its sums are, for what mileage and how long", async ({ page }) => {
  await openApp(page, { storage: savedWith([], { shared: { km: 20000, years: 5 } }) });
  await expect(page.locator("#lterms")).toHaveText(/^20\sтис\.\sкм на рік, 5 років$/);
  await expect(page.locator("#lsum")).toHaveText("Усі витрати");
  await page.locator("#bsort").selectOption("value");
  await expect(page.locator("#lsum")).toHaveText("Ціна покупки");
  await rows(page).first().locator(".row").click();
  await expect(page.locator("#details .resn")).toContainText(/усі витрати на місяць.*на рік \(20\sтис\.\sкм\)/);
  await page.keyboard.press("Escape");
  await page.locator("#lterms").click();
  await expect(page.locator("#pane-settings")).toBeVisible();
});
