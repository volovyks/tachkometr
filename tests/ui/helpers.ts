// Shared by the UI checks: open the site, wait for the list, catch page errors.
import { expect, test as base, type Page } from "@playwright/test";
import { readJson } from "../../scripts/lib/site.ts";
import { STORED } from "../../src/js/data/storage.ts";
import type { SavedState } from "../../src/js/store.ts";
import type { Visit } from "../../src/js/ui/analytics.ts";

// what the stand-ins for the clipboard, the share menu, the counter and Chrome's install offer were given
declare global {
  interface Window {
    __copied: string[];
    __shared: ShareData[];
    __gc: Visit[];
    __installPrompted?: number;
  }
}

export { expect };
/** Where the site keeps its state in localStorage. */
export const KEY = STORED.state;

// Every check fails if the page had a JavaScript error.
// External addresses (the visit counter, AUTO.RIA) are blocked: checks do not depend on the network and count nothing.
export const test = base.extend<{ pageErrors: string[] }>({
  pageErrors: [
    async ({}, use) => {
      await use([]);
    },
    { scope: "test" }
  ],
  page: async ({ page, pageErrors }, use) => {
    page.on("pageerror", (e) => pageErrors.push(e.message));
    await page.route(/^https?:\/\/(?!localhost[:/]|127\.0\.0\.1[:/])/, (r) => r.abort());
    await use(page);
    expect(pageErrors, "JavaScript errors on the page").toEqual([]);
  }
});
// Cars for the comparison checks: old short ids that the site still supports for old saves.
// If one is no longer in cars.csv, the next one from the spare list is used.
const PREFERRED_CARS = ["octavia", "corolla-h", "tesla3", "logan", "leaf", "model-y", "outlander-phev", "ioniq5-22"];
let idSet: Set<string> | null = null;
export function pickCars(count: number) {
  if (!idSet) {
    const { s: strings, d: dictionary } = readJson("site/cars.min.json").cols.id;
    idSet = new Set(strings ?? dictionary);
  }
  const ids = PREFERRED_CARS.filter((id) => idSet!.has(id)).slice(0, count);
  if (ids.length < count) throw new Error("cars.min.json lacks cars from PREFERRED_CARS, add other ids");
  return ids;
}

export const isPhone = (page: Page) => page.viewportSize()!.width < 900;

interface Opening {
  hash?: string;
  /** false: the first-visit tips are already "seen"; true: as for a new visitor. */
  tour?: boolean;
  /** Put into localStorage before loading: saved cars and settings. */
  storage?: object | null;
  wait?: "list" | "none";
  /** Opens all the folded sections of the comparison (profile, money over the years, details), as if the visitor had. */
  unfold?: boolean;
}

/** Opens the site and waits until the list of models appears. */
export async function openApp(
  page: Page,
  { hash = "", tour = false, storage = null, wait = "list", unfold = false }: Opening = {}
) {
  await page.addInitScript(
    ({ STORED, tour, storage, unfold }) => {
      if (sessionStorage.getItem("__tm_init")) return; // first load only: after that the page lives on its own saved state
      sessionStorage.setItem("__tm_init", "1");
      if (!tour) localStorage.setItem(STORED.tour, "1");
      if (storage) localStorage.setItem(STORED.state, JSON.stringify(storage));
      if (unfold) localStorage.setItem(STORED.folds, "{}");
    },
    { STORED, tour, storage, unfold }
  );
  await page.goto("/" + hash);
  // car table loaded: showLoaded() in js/ui/load-state.ts writes the catalog summary into #coverage
  if (wait === "list") await expect(page.locator("#coverage")).toContainText("У каталозі", { timeout: 20_000 });
}

/** Saved state with chosen cars (format 13, as saveState() in js/store.ts writes it). */
export function savedWith(ids: string[], extra: object = {}) {
  return { fmt: 14, shared: {}, filter: {}, cars: ids.map((id) => ({ id, star: true })), ...extra };
}

/** What is saved in localStorage under the site's key right now. */
export async function saved(page: Page): Promise<SavedState | null> {
  return page.evaluate((KEY) => JSON.parse(localStorage.getItem(KEY) || "null"), KEY);
}

/** Ids of the cars in the comparison now (from the saved state). */
export async function starredIds(page: Page) {
  const s = await saved(page);
  return s?.cars ? s.cars.filter((c) => c.star).map((c) => c.id) : [];
}

/** Number from text like "$4 144" or "18 790 ₴". */
export function money(text: string | null) {
  return Number(
    String(text)
      .replace(/[^\d,.-]/g, "")
      .replace(",", ".")
  );
}

/** Opens the card of the first model in the list (or the one containing text). */
export async function openCard(page: Page, text?: string) {
  const row = text
    ? page.locator("#carList li.mrow .row", { hasText: text }).first()
    : page.locator("#carList li.mrow .row").first();
  await row.click();
  const dlg = page.locator("#details");
  await expect(dlg).toBeVisible();
  return dlg;
}

/** Opens the filter panel on a phone; on a computer it is always visible. */
export async function showFilters(page: Page) {
  if (isPhone(page)) {
    await page.locator("#fbtn").click();
    await expect(page.locator("#filters")).toBeVisible();
    await expect(page.locator("body")).toHaveClass(/fopen/); // set a moment later: what the open sheet hides is hidden only now
  }
}
export async function hideFilters(page: Page) {
  if (isPhone(page)) {
    await page.locator("#fdone").click();
    await expect(page.locator("#filters")).toBeHidden();
  }
}

export async function goTab(page: Page, name: string) {
  await page.locator("#tab-" + name).click();
  await expect(page.locator("#pane-" + name)).toBeVisible();
}

/** The page is no wider than the window: no horizontal scrolling. */
export async function expectNoSideScroll(page: Page) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over, "the page is wider than the screen by " + over + " px").toBeLessThanOrEqual(1);
}
