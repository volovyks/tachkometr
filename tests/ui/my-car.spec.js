// «Моє авто»: a car marked as yours shows its monthly cost at the top of «Каталог», at your own mileage;
// «Поділитися» says «коштує мені» and sends ?s=my#my=<id>~<thousand km>; such a link shows «Авто друга».
"use strict";
const { test, expect, openApp, openCard } = require("./helpers");

async function stub(page) {
  await page.addInitScript(() => {
    window.__gc = [];
    window.goatcounter = { count: (v) => window.__gc.push(v) };
    window.__copied = [];
    Object.defineProperty(navigator, "clipboard", { value: { writeText: (t) => (window.__copied.push(t), Promise.resolve()) }, configurable: true });
    try { delete Navigator.prototype.share; } catch (e) {}
  });
}
const events = (page) => page.evaluate(() => window.__gc.filter((v) => v.event).map((v) => v.path));

test.describe("моє авто", () => {
  test("«Це моє авто» показує вартість на місяць нагорі «Каталогу», пробіг її змінює", async ({ page }) => {
    await stub(page);
    await openApp(page);
    const dlg = await openCard(page, "Octavia");
    const id = await dlg.locator(".cmpb").getAttribute("data-star");
    await dlg.locator(".tomine[data-mine]").click();
    await expect(dlg.locator(".tomine")).toContainText("Моє авто: ≈");
    await page.keyboard.press("Escape");
    const box = page.locator("#myCar");
    await expect(box).toContainText("коштує вам");
    await expect(box.locator(".mybig")).toContainText("грн");
    const before = await box.locator(".myn").textContent();
    await page.evaluate(() => {
      const r = document.getElementById("mineKm");
      r.value = 40000;
      r.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await expect(box.locator(".myn")).not.toHaveText(before);
    await page.reload();
    await expect(page.locator("#myCar .myname")).toBeVisible();
    await expect(page.locator("#mineKm")).toHaveValue("40000");
    expect(await events(page)).toEqual([]);
    expect(id).toBeTruthy();
  });

  test("«Поділитися» для свого авто: «коштує мені», пробіг і ?s=my у посиланні", async ({ page }) => {
    await stub(page);
    await openApp(page);
    const dlg = await openCard(page, "Octavia");
    const id = await dlg.locator(".cmpb").getAttribute("data-star");
    await dlg.locator(".tomine[data-mine]").click();
    await page.keyboard.press("Escape");
    await page.locator("#mineShare").click();
    const txt = await page.evaluate(() => window.__copied.at(-1));
    expect(txt).toContain("коштує мені");
    expect(txt).toContain("км на рік");
    expect(txt).toMatch(/\?s=my#my=.+~\d+$/);
    await expect.poll(() => events(page)).toContainEqual("shared/my-copy/" + id);
  });

  test("посилання від друга показує «Авто друга», рахує візит і прибирає мітку", async ({ page }) => {
    await stub(page);
    await openApp(page);
    const id = await page.evaluate(() => {
      const r = document.querySelector("#restList [data-edit]");
      return r && r.getAttribute("data-edit");
    });
    await openApp(page, { hash: "?s=my#my=" + encodeURIComponent(id) + "~25" });
    const box = page.locator("#myCar");
    await expect(box).toHaveClass(/friend/);
    await expect(box).toContainText("Авто друга");
    await expect(box).toContainText("25 000");
    await expect.poll(() => events(page)).toContainEqual("fromshare/my/" + id);
    expect(page.url()).not.toContain("s=my");
    await box.locator("[data-mine-close]").click();
    await expect(box).not.toHaveClass(/friend/);
  });
});
