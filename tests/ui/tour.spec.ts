// First-visit tips: welcome, five steps on the real controls (search, add, compare, change the mileage), "Пропустити", shown only once, "Показати підказки" in settings.
import type { Locator, Page } from "@playwright/test";
import { test, expect, openApp, goTab, saved, starredIds, savedWith, pickCars, KEY } from "./helpers.ts";

const tour = (page: Page) => page.locator(".tour");
const next = (page: Page) => page.locator('.tour [data-tour="next"]');

const back = (page: Page) => page.locator('.tour [data-tour="back"]');
const step = (page: Page, n: number, title: string) =>
  Promise.all([
    expect(page.locator(".tour .tour-k")).toContainText(`КРОК ${n} ІЗ 5`),
    expect(page.locator(".tour #tourT")).toHaveText(title)
  ]);
const km = async (page: Page) => (await saved(page))?.shared?.km ?? 15000; // only what differs from the default is saved

type Box = NonNullable<Awaited<ReturnType<Locator["boundingBox"]>>>;

// the tour covers the page and passes a press on to the lit-up control: a real press at its place, not on the element
async function pressAt(page: Page, target: Locator) {
  await expect(target).toBeVisible();
  let box: Box | null = null;
  let was: Box | null = null;
  await expect
    .poll(async () => {
      was = box;
      box = await target.boundingBox();
      return !!was && was.y === box?.y;
    })
    .toBe(true);
  await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
}
const tipFits = async (page: Page) => {
  const tip = page.locator(".tour .tour-tip");
  await expect(tip).toBeVisible();
  await expect(tip).toBeInViewport({ ratio: 0.9 });
};

// all the way with «Далі»: the tour does everything itself
async function walk(page: Page) {
  await expect(page.locator(".tour #tourT")).toContainText("Вітаємо");
  await next(page).click();
  for (const [n, title] of [
    [1, "Знайдіть перше авто"],
    [1, "Додайте до порівняння"],
    [2, "Знайдіть друге авто"],
    [2, "Додайте й друге"],
    [3, "Перейдіть до порівняння"],
    [4, "Порівняйте"],
    [5, "Підлаштуйте під себе"]
  ] as const) {
    await step(page, n, title);
    await tipFits(page);
    if (title.startsWith("Додайте")) await expect(page.locator("#details")).toBeVisible();
    await next(page).click();
  }
  await step(page, 5, "Ось різниця");
  await tipFits(page);
}

test.describe("first-visit hints", () => {
  test("«Далі» all the way: two examples found, added and compared, the changed mileage is taken back", async ({
    page
  }) => {
    await openApp(page, { tour: true });
    await walk(page);
    await expect.poll(() => km(page)).toBe(50000);
    // the examples are chosen so that the mileage changes which car is cheaper; if prices moved, pick another pair (EXAMPLE_CARS in js/ui/tour/screens.ts)
    await expect(page.locator(".tour #tourD")).toContainText("Тепер дешевше");
    await expect(page.locator(".tour .tour-diff b")).toHaveCount(2);
    await next(page).click();
    await expect(tour(page)).toHaveCount(0);
    await expect(page.locator("#details")).toBeHidden();
    await expect(page.locator("#tab-compare")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#tabCount")).toHaveText("2");
    await expect.poll(() => starredIds(page)).toHaveLength(2);
    await expect.poll(() => km(page)).toBe(15000);
    await goTab(page, "browse");
    await expect(page.locator("#q")).toHaveValue("");
  });

  test("by hand: own cars typed into the search, own mileage; all of it stays", async ({ page }) => {
    await openApp(page, { tour: true });
    await next(page).click();
    const row = page.locator("#restList li.mrow .row").first();
    for (const [n, name] of [
      [1, "Golf"],
      [2, "Corolla"]
    ] as const) {
      await step(page, n, n === 1 ? "Знайдіть перше авто" : "Знайдіть друге авто");
      await pressAt(page, page.locator("#q"));
      await expect(page.locator("#q")).toBeFocused();
      await page.keyboard.type(name);
      await expect(row).toContainText(name);
      await pressAt(page, row);
      await expect(page.locator("#details")).toBeVisible();
      await expect(page.locator(".tour #tourT")).toContainText("Додайте");
      await pressAt(page, page.locator("#details .cmpb"));
      await expect(page.locator("#details")).toBeHidden();
    }
    await step(page, 3, "Перейдіть до порівняння");
    await pressAt(page, page.locator("#restList .lgo"));
    await step(page, 4, "Порівняйте");
    await next(page).click();
    await step(page, 5, "Підлаштуйте під себе");
    await pressAt(page, page.locator('#cmpBar [data-setting="km"][data-value="20000"]'));
    await step(page, 5, "Ось різниця");
    await expect(page.locator(".tour #tourD")).toContainText("20 тис. км");
    await expect(page.locator('.tour [data-tour="skip"]')).toHaveCount(0); // no examples to remove
    await next(page).click();
    await expect.poll(() => starredIds(page)).toHaveLength(2);
    await expect.poll(() => km(page)).toBe(20000);
  });

  test("a card closed without adding returns to the search; «Назад» takes the car out again", async ({ page }) => {
    await openApp(page, { tour: true });
    await next(page).click();
    await next(page).click();
    await step(page, 1, "Додайте до порівняння");
    await page.goBack(); // the phone's Back closes the card
    await step(page, 1, "Знайдіть перше авто");
    await expect(page.locator("#q")).toHaveValue("Octavia");
    await next(page).click();
    await step(page, 1, "Додайте до порівняння");
    await next(page).click();
    await step(page, 2, "Знайдіть друге авто");
    await expect.poll(() => starredIds(page)).toHaveLength(1);
    await back(page).click();
    await step(page, 1, "Знайдіть перше авто");
    await expect.poll(() => starredIds(page)).toEqual([]);
  });

  test("the same car twice is not removed: the tour asks for another one", async ({ page }) => {
    await openApp(page, { tour: true });
    await next(page).click();
    await next(page).click();
    await step(page, 1, "Додайте до порівняння");
    await next(page).click();
    await step(page, 2, "Знайдіть друге авто");
    await pressAt(page, page.locator("#q"));
    await page.keyboard.type("Octavia");
    await expect(page.locator("#restList li.mrow").first()).toContainText("Octavia");
    await page.keyboard.press("Enter");
    await step(page, 2, "Додайте й друге");
    await expect(page.locator(".tour #tourD")).toContainText("щойно додали");
    await next(page).click();
    await step(page, 2, "Знайдіть друге авто");
    await expect.poll(() => starredIds(page)).toHaveLength(1);
  });

  test("a reload halfway leaves no example cars behind", async ({ page }) => {
    await openApp(page, { tour: true });
    await next(page).click();
    await next(page).click();
    await step(page, 1, "Додайте до порівняння");
    await next(page).click();
    await step(page, 2, "Знайдіть друге авто");
    await page.reload();
    await expect(page.locator(".tour #tourT")).toContainText("Вітаємо");
    expect(await starredIds(page)).toEqual([]);
    await expect(page.locator("#q")).toHaveValue("");
  });

  test("replayed over one's own cars, filters and mileage, it leaves them as they were", async ({ page }) => {
    const own = pickCars(3);
    await openApp(page, {
      hash: "#settings",
      storage: savedWith(own, { filter: { fuel: ["diesel"] }, shared: { km: 20000 } })
    });
    await page.locator("#tourAgain").click();
    await walk(page);
    await page.locator('.tour [data-tour="skip"]').click();
    await expect(tour(page)).toHaveCount(0);
    await expect.poll(async () => (await starredIds(page)).sort()).toEqual([...own].sort());
    await expect.poll(() => km(page)).toBe(20000);
    await expect.poll(async () => (await saved(page))!.filter!.fuel).toEqual(["diesel"]);
  });

  test("«Пропустити» removes the hints and examples, and they do not appear again", async ({ page }) => {
    await openApp(page, { tour: true });
    await expect(tour(page)).toBeVisible();
    await next(page).click();
    await next(page).click();
    await step(page, 1, "Додайте до порівняння");
    await next(page).click(); // the first example is added
    await step(page, 2, "Знайдіть друге авто");
    await page.locator('.tour [data-tour="skip"]').click();
    await expect(tour(page)).toHaveCount(0);
    await expect(page.locator("#tab-browse")).toHaveAttribute("aria-selected", "true");
    await expect.poll(() => starredIds(page)).toEqual([]);
    expect(await page.evaluate((k) => localStorage.getItem(k + "-tour"), KEY)).toBe("1");
    await page.reload();
    await expect(page.locator("#coverage")).toContainText("У каталозі");
    await page.waitForTimeout(800);
    await expect(tour(page)).toHaveCount(0);
  });

  test("keys: → next, ← back, Esc closes", async ({ page, isMobile }) => {
    test.skip(isMobile, "keyboard is desktop only");
    await openApp(page, { tour: true });
    await expect(tour(page)).toBeVisible();
    await expect(next(page)).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await step(page, 1, "Знайдіть перше авто");
    await page.keyboard.press("ArrowRight");
    await step(page, 1, "Додайте до порівняння");
    await page.keyboard.press("ArrowLeft");
    await step(page, 1, "Знайдіть перше авто");
    await page.keyboard.press("Escape");
    await expect(tour(page)).toHaveCount(0);
  });

  test("someone who already has cars in the comparison does not see the hints", async ({ page }) => {
    await openApp(page, { tour: true, storage: savedWith(pickCars(1)) });
    await page.waitForTimeout(800);
    await expect(tour(page)).toHaveCount(0);
  });

  // a link shows what was sent first: a car someone sent, a part of «Як ми рахуємо» from a model page or the ranking
  for (const [what, hash] of [
    ['a friend\'s old "My car"', () => "?s=my#my=" + pickCars(1)[0] + "~15"],
    ["«Як ми рахуємо» from a link", () => "#how-what"]
  ] as const) {
    test(`a newcomer from a link to ${what} sees it first, not the tour`, async ({ page }) => {
      await openApp(page, { tour: true, hash: hash() });
      await page.waitForTimeout(1000); // the tour would start 350 ms after the cars load
      await expect(tour(page)).toHaveCount(0);
    });
  }

  test("«Показати підказки» in settings starts them again", async ({ page }) => {
    await openApp(page, { hash: "#settings" });
    await page.locator("#tourAgain").click();
    await expect(tour(page)).toBeVisible();
    await expect(page.locator(".tour #tourT")).toContainText("Вітаємо");
    await page.locator('.tour [data-tour="skip"]').click();
    await expect(tour(page)).toHaveCount(0);
  });
});
