// The script of the model pages (src/js/model-page.ts): visits from shared links and «Поділитися».
import type { Page } from "@playwright/test";
import { extname } from "node:path";
import { run, temporarySite } from "../lib/build.ts";
import { expect, test } from "./helpers.ts";

const SLUG = "skoda-octavia";
const CAR = "octavia4-22";
let site: ReturnType<typeof temporarySite>;

test.beforeAll(() => {
  site = temporarySite();
  run("node", "build_model_pages.ts", "--out", site.dir);
});
test.afterAll(() => site.remove());

/** The built pages are answered from a temporary folder; styles and scripts come from site/ as usual. */
async function openModelPage(page: Page, address = "") {
  await page.route("**/auto/**", (route) => {
    const { pathname } = new URL(route.request().url());
    const isPage = !extname(pathname);
    return isPage
      ? route.fulfill({ contentType: "text/html", body: site.read(`${pathname}index.html`) })
      : route.fulfill({ status: 404 });
  });
  await page.addInitScript(() => {
    window.__gc = [];
    window.__copied = [];
    window.goatcounter = { count: (visit) => window.__gc.push(visit) };
    const clipboard = { writeText: async (text: string) => window.__copied.push(text) };
    Object.defineProperty(navigator, "clipboard", { value: clipboard });
    Reflect.deleteProperty(Navigator.prototype, "share");
  });
  await page.goto(`/auto/${SLUG}/${address}`);
}
const counted = (page: Page) => page.evaluate(() => window.__gc.map(({ path }) => path));

test("a link to a version shows its cost, opens it in the calculator and is counted once", async ({ page }) => {
  await openModelPage(page, `?car=${CAR}&s=car`);
  await expect(page.locator("[data-sent]")).toBeVisible();
  await expect(page.locator("[data-sent-sum]")).toHaveText(/^≈[\d\s]+грн на місяць$/);
  for (const link of await page.locator("a[data-app]").all())
    await expect(link).toHaveAttribute("href", new RegExp(`#car=${CAR}$`));
  expect(await counted(page)).toEqual([`fromshare/car/${CAR}`]);
  expect(page.url()).toMatch(new RegExp(`/auto/${SLUG}/\\?car=${CAR}$`));
});

test("an ordinary visit counts nothing and shows no version", async ({ page }) => {
  await openModelPage(page);
  await expect(page.locator("h1")).toContainText("Skoda Octavia");
  await expect(page.locator("[data-sent]")).toBeHidden();
  expect(await counted(page)).toEqual([]);
});

test("«Поділитися» copies the message with a marked link", async ({ page, isMobile }) => {
  await openModelPage(page);
  const button = page.locator("[data-share]");
  await button.click();
  await expect(button).toContainText("✓ Скопійовано");
  const [message] = await page.evaluate(() => window.__copied);
  expect(message).toMatch(new RegExp(`грн на місяць .*/auto/${SLUG}/\\?s=page$`));
  const events = [`share/page/${SLUG}`, ...(isMobile ? [`share-nomenu/page/${SLUG}`] : []), `shared/page-copy/${SLUG}`];
  expect(await counted(page)).toEqual(events);
  await expect(button).toHaveText("Поділитися", { timeout: 5000 });
});
