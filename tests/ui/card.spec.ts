// Model card: opening, choosing generation, version and year, closing (✕, Esc, "Назад"), link to the car, similar cars.
import type { Page } from "@playwright/test";
import {
  test,
  expect,
  openApp,
  openCard,
  starredIds,
  expectNoSideScroll,
  isPhone,
  pickCars,
  savedWith
} from "./helpers.ts";

// Opens the line «Покоління»/«Модифікація» on a phone; on a computer the choices are always shown.
async function openChoice(page: Page, k: string) {
  const box = page.locator(`#details details.vsel:has([data-pick="${k}"])`);
  if (!(await box.count())) return;
  if ((await box.getAttribute("open")) === null) await box.locator("summary").click();
}

const title = (page: Page) => page.locator("#dtTitle");
const closeBtn = (page: Page) => page.locator("#details [data-dt-close]:visible").first();

test.describe("model card", () => {
  test("opens from a list row and shows the name, the cost and the version choice", async ({ page }) => {
    await openApp(page);
    const name = (await page.locator("#carList li.mrow .row").first().locator(".nmt").textContent())!.trim();
    const dlg = await openCard(page);
    await expect(page).toHaveURL(/#car=/);
    await expect(title(page)).toContainText(name);
    await expect(dlg.locator(".cmpb")).toBeVisible();
    await expect(dlg.locator('[data-pick="year"]').first()).toBeVisible();
    await expect(dlg).toContainText(/\d\sгрн/);
    await expectNoSideScroll(page);
  });

  test("«Скільки коштує» splits the cost into «З кишені» and «Невидимі», and the group totals add up to the whole", async ({
    page
  }) => {
    await openApp(page);
    const dlg = await openCard(page, "Octavia");
    const groups = dlg.locator(".rgrp");
    await expect(groups).toHaveCount(2);
    await expect(groups.nth(0)).toContainText("З кишені");
    await expect(groups.nth(1)).toContainText("Невидимі");
    await expect(dlg.locator(".rgrp + .rows li")).toHaveCount(6);
    const num = (t: string) => +t.replace(/[^\d]/g, "");
    const sums = await groups.locator(".amt").allTextContents();
    const parts = await dlg.locator(".rows li > .amt").evaluateAll((els) => els.map((e) => e.firstChild!.textContent!));
    const total = parts.reduce((a, t) => a + num(t), 0);
    // each sum is rounded on its own, so they may differ by a few units
    expect(Math.abs(num(sums[0]) + num(sums[1]) - total)).toBeLessThanOrEqual(30);
  });

  test('an old "My car" link (#my=<id>~<thousand km>) opens the card of that version', async ({ page }) => {
    const id = pickCars(1)[0];
    await openApp(page, { hash: "?s=my#my=" + encodeURIComponent(id!) + "~25" });
    await expect(page.locator("#details")).toBeVisible();
    await expect(page).toHaveURL(/#car=/);
    expect(decodeURIComponent(page.url().split("#car=")[1])).toBe(id);
  });

  test("choosing another year, generation and modification changes the version in the card and the address", async ({
    page
  }) => {
    await openApp(page);
    await openCard(page, "Octavia");
    const url0 = page.url(),
      t0 = await title(page).textContent();

    const year = page.locator('#details [data-pick="year"][aria-pressed="false"]').first();
    const y = await year.getAttribute("data-v");
    await year.click();
    await expect(page.locator(`#details [data-pick="year"][data-v="${y}"]`)).toHaveAttribute("aria-pressed", "true");
    await expect(title(page)).toContainText(y!);
    expect(page.url()).not.toBe(url0);

    // on a phone generation and modification are one line each; a tap opens the list
    await openChoice(page, "generation");
    const gen = page.locator('#details [data-pick="generation"][aria-pressed="false"]').first();
    const g = await gen.getAttribute("data-v");
    await gen.click();
    await expect(page.locator(`#details [data-pick="generation"][data-v="${g}"]`)).toHaveAttribute(
      "aria-pressed",
      "true"
    );

    await openChoice(page, "modification");
    const ver = page.locator('#details [data-pick="modification"][aria-pressed="false"]').first();
    if (await ver.count()) {
      await ver.click();
      await expect(title(page)).not.toHaveText(t0!);
    }
    // the card stays open the whole time
    await expect(page.locator("#details")).toBeVisible();
  });

  test("closes with ✕ and restores the list address", async ({ page }) => {
    await openApp(page);
    await openCard(page);
    await closeBtn(page).click();
    await expect(page.locator("#details")).toBeHidden();
    await expect(page).not.toHaveURL(/#car=/);
  });

  test("closes with Esc and returns focus to the row", async ({ page, isMobile }) => {
    test.skip(isMobile, "keyboard is desktop only");
    await openApp(page);
    await openCard(page);
    await page.keyboard.press("Escape");
    await expect(page.locator("#details")).toBeHidden();
    await expect(page.locator("#carList li.mrow .row").first()).toBeFocused();
  });

  test("the browser's Back button closes the card, not the site", async ({ page }) => {
    await openApp(page);
    await openCard(page);
    await page.goBack();
    await expect(page.locator("#details")).toBeHidden();
    await expect(page).toHaveURL(/localhost:\d+\//);
    await expect(page.locator("#carList li.mrow").first()).toBeVisible();
  });

  test("a #car=… link opens the card of that version", async ({ page }) => {
    await openApp(page);
    const id = await page.locator("#carList li.mrow .row").nth(1).getAttribute("data-edit");
    await page.goto("/#car=" + encodeURIComponent(id!));
    await expect(page.locator("#details")).toBeVisible();
    await expect(page.locator("#details .cmpb")).toHaveAttribute("data-star", id!);
    // closing a card opened from a link keeps the person on the site
    await closeBtn(page).click();
    await expect(page.locator("#details")).toBeHidden();
    await expect(page.locator("#tab-browse")).toHaveAttribute("aria-selected", "true");
  });

  test("a link to a missing car just opens the catalog", async ({ page }) => {
    await openApp(page, { hash: "#car=nema-takoho-avto" });
    await expect(page.locator("#details")).toBeHidden();
  });

  test("«Додати до порівняння» adds the version and closes the card; from the card again it is removed", async ({
    page
  }) => {
    await openApp(page);
    const dlg = await openCard(page);
    const btn = dlg.locator(".cmpb");
    const id = await btn.getAttribute("data-star");
    await expect(btn).toHaveText("Додати до порівняння");
    const width = (await btn.boundingBox())!.width;
    await btn.click();
    // the new state is shown first, a second tap does not undo it, then the card closes
    await expect(btn).toHaveText("Додано до порівняння", { timeout: 700 });
    // the same news for screen readers is never drawn on the page
    const say = await page
      .locator("#say")
      .evaluate((e: HTMLElement) => [e.offsetWidth, e.offsetHeight, getComputedStyle(e).position]);
    expect(say).toEqual([1, 1, "absolute"]);
    expect(await btn.evaluate((b) => getComputedStyle(b).animationName)).toBe("addFill");
    expect(Math.abs((await btn.boundingBox())!.width - width)).toBeLessThan(1);
    await btn.click({ timeout: 500 });
    await expect(dlg).toBeHidden();
    await expect(page.locator("#tab-browse")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#tabCount")).toHaveText("1");
    await expect.poll(() => starredIds(page)).toEqual([id]);
    await page.locator(`#carList li.starred .row[data-edit="${id}"]`).click();
    await expect(btn).toHaveText("Прибрати з порівняння");
    await btn.click();
    await expect(dlg).toBeVisible();
    await expect(btn).toHaveAttribute("aria-pressed", "false");
    await expect.poll(() => starredIds(page)).toEqual([]);
  });

  test("another year picked right after adding keeps the card open", async ({ page }) => {
    await openApp(page);
    const dlg = await openCard(page, "Octavia");
    await dlg.locator(".cmpb").click();
    await dlg.locator('[data-pick="year"][aria-pressed="false"]').first().click();
    await expect(dlg.locator(".cmpb")).toHaveText("Додати до порівняння");
    await page.waitForTimeout(1200);
    await expect(dlg).toBeVisible();
    await expect(page.locator("#tabCount")).toHaveText("1");
  });

  test("adding from far down the list leaves the list where it was", async ({ page }) => {
    await openApp(page);
    const row = page.locator("#carList li.mrow .row").nth(20);
    await row.scrollIntoViewIfNeeded();
    const name = await row.getAttribute("data-edit");
    const top = () =>
      page.locator(`#carList li.mrow .row[data-edit="${name}"]`).evaluate((e) => e.getBoundingClientRect().y);
    const before = await top();
    await row.click();
    await page.locator("#details .cmpb").click();
    await expect(page.locator("#details")).toBeHidden();
    await expect(page.locator("#tabCount")).toHaveText("1");
    await page.waitForTimeout(300);
    expect(Math.abs((await top()) - before)).toBeLessThan(3);
  });

  test("removing keeps the button's place and width, and the card does not shift", async ({ page }) => {
    const [id] = pickCars(1);
    await openApp(page, { storage: savedWith([id]), hash: "#car=" + id });
    const dlg = page.locator("#details");
    const btn = dlg.locator(".cmpb");
    await expect(btn).toHaveAttribute("aria-pressed", "true");
    // places inside the card, so the card sliding in or scrolling on click does not count as a move
    const places = () =>
      page.evaluate(() => {
        const d = document.querySelector("#details")!;
        const at = (el: Element) => {
          const r = el.getBoundingClientRect();
          return { x: r.x, y: r.y - d.getBoundingClientRect().y + d.scrollTop, w: r.width, h: r.height };
        };
        return { btn: at(d.querySelector(".cmpb")!), next: at(d.querySelector(".vpicker")!) };
      });
    const before = await places();
    await btn.click();
    await expect(btn).toHaveAttribute("aria-pressed", "false");
    await expect(dlg.locator("[data-goto=compare]")).toHaveCount(0);
    const after = await places();
    for (const k of ["x", "y", "w", "h"] as const) expect(Math.abs(after.btn[k] - before.btn[k])).toBeLessThan(1);
    expect(Math.abs(after.next.y - before.next.y)).toBeLessThan(1);
  });

  test("«Поділитися» on a computer copies the text with the cost and the address of this version", async ({
    page,
    context,
    browserName
  }) => {
    test.skip(browserName !== "chromium", "clipboard permission exists only in Chromium");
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
    expect(txt).toMatch(
      new RegExp(
        "/auto/[a-z0-9-]+/\\?car=" + encodeURIComponent(id!).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "&s=car$"
      )
    );
  });

  test("the parts of the card fold under their headings, and what is folded stays so in the next car", async ({
    page
  }) => {
    await openApp(page);
    const dlg = await openCard(page, "Octavia");
    const part = (name: string) => dlg.locator(`[data-section="${name}"]`);
    for (const name of ["cost", "specs", "similar"]) await expect(part(name)).toHaveAttribute("open", "");
    await part("specs").locator("summary").click();
    await expect(part("specs").locator(".specs")).toBeHidden();
    await part("similar").locator(".row").first().click();
    await expect(title(page)).not.toContainText("Octavia");
    await expect(part("specs")).not.toHaveAttribute("open", "");
    await expect(part("cost")).toHaveAttribute("open", "");
  });

  test("«Схожі авто» open another model in the same card", async ({ page }) => {
    await openApp(page);
    await openCard(page, "Octavia");
    const sim = page.locator("#details .simlist .row").first();
    await sim.scrollIntoViewIfNeeded();
    const id = await sim.getAttribute("data-select");
    await sim.click();
    await expect(page.locator("#details .cmpb")).toHaveAttribute("data-star", id!);
    await expect(title(page)).not.toContainText("Octavia");
  });

  test("the price is above the version choice, «Додати до порівняння» and «Поділитися» are under it, and the choice is folded", async ({
    page
  }) => {
    await openApp(page);
    const dlg = await openCard(page, "Octavia");
    const price = (await dlg.locator(".resn").boundingBox())!;
    const pick = (await dlg.locator(".vpicker").boundingBox())!;
    const share = (await dlg.locator(".shareb").boundingBox())!;
    expect(price.y).toBeLessThan(pick.y);
    expect(share.y).toBeGreaterThanOrEqual(pick.y + pick.height);
    await expect(dlg.locator(".cmpb")).toBeInViewport();
    await expect(dlg.locator('details.vsel:has([data-pick="modification"])')).not.toHaveAttribute("open", "");
    await expect(dlg.locator('details.vsel:has([data-pick="modification"]) summary')).toContainText("Модифікація");
  });

  test("the version choice does not repeat the cost and the price of the chosen year", async ({ page }) => {
    await openApp(page, { hash: "#car=octavia" });
    const cost = (await page.locator("#details .resn .big").innerText()).match(/[\d\u00A0 ]+/)![0].trim();
    await expect(page.locator("#details .yrow")).toBeVisible();
    await expect(page.locator("#details .vpicker .years")).not.toContainText(cost);
  });
});

test("the heading stays on top while the card is scrolled, and the page under it does not jump", async ({ page }) => {
  await openApp(page, { hash: "#car=" + pickCars(1)[0] });
  const dialog = page.locator("#details");
  await expect(dialog).toBeVisible();
  const height = () => dialog.evaluate((d) => d.scrollHeight);
  const before = await height();
  await dialog.evaluate((d) => d.scrollTo(0, 600));
  await expect.poll(() => dialog.evaluate((d) => d.style.getPropertyValue("--shrink"))).toBe("1");
  await expect(dialog.locator("#dtTitle .nmtext")).toBeInViewport({ ratio: 0.99 });
  await expect(dialog.locator(".head .dtsub")).toBeInViewport({ ratio: 0.99 });
  await expect(closeBtn(page)).toBeInViewport({ ratio: 0.99 });
  expect(await height()).toBe(before);
  for (const name of ["Потужність", "Коробка", "Марка"]) await expect(dialog.locator(".specs")).not.toContainText(name);
});

test("on a tablet the list behind the open card does not scroll, and it keeps its place", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await openApp(page);
  await page.evaluate(() => window.scrollTo(0, 500));
  const place = () => page.evaluate(() => Math.round(window.scrollY));
  await expect.poll(place).toBe(500);
  await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("#restList li.mrow .row")].at(12)!.click());
  const dialog = page.locator("#details");
  await expect(dialog).toBeVisible();
  expect(await place()).toBe(500);
  const canPageScroll = () => page.evaluate(() => getComputedStyle(document.documentElement).overflowY !== "hidden");
  expect(await canPageScroll()).toBe(false);
  // a finger that moves over the dark area is stopped, over the card it is not
  const isStopped = (selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((e) => !e.dispatchEvent(new Event("touchmove", { bubbles: true, cancelable: true })));
  expect(await isStopped("#details")).toBe(true);
  expect(await isStopped("#details .rows li")).toBe(false);
  await closeBtn(page).click();
  await expect(dialog).toBeHidden();
  expect(await place()).toBe(500);
  expect(await canPageScroll()).toBe(true);
});

test("the market price stands under the cost and follows the chosen year", async ({ page }) => {
  await openApp(page);
  const dialog = await openCard(page, "Octavia");
  const price = dialog.locator(".market b");
  await expect(price).toBeInViewport();
  await expect(dialog.locator(".resn .big")).toHaveText(/грн витрат на місяць$/); // not a loan payment
  await expect(price).toHaveText(/\d.*\sгрн$/);
  const before = await price.textContent();
  await dialog.locator('[data-pick="year"][aria-pressed="false"]').last().click();
  await expect(price).not.toHaveText(before!);
});

test("the cost of a kilometre stands under the breakdown", async ({ page }) => {
  await openApp(page);
  const dialog = await openCard(page, "Octavia");
  await expect(dialog.locator('[data-section="cost"] .perkm')).toHaveText(/^Один кілометр\d+,\d\d\sгрн$/);
});

test("a car that does not drive has no cost of a kilometre", async ({ page }) => {
  await openApp(page, { storage: savedWith([], { shared: { km: 0 } }) });
  const dialog = await openCard(page, "Octavia");
  await expect(dialog.locator(".rgrp")).toHaveCount(2);
  await expect(dialog.locator(".perkm")).toHaveCount(0);
});
