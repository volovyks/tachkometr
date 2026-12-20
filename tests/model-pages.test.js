// Model pages (scripts/build_model_pages.js): the page's own script is valid JavaScript, goes after the counter's tag
// (it waits for that script to load), and «Поділитися» is on every model page. What the script does in a browser
// (?s=page, events, the tag taken off the address) was checked by hand: see the pull request.
"use strict";
const {describe, it, before, after} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path"), vm = require("vm");
const {execFileSync} = require("child_process");

let dir;
before(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "tm-pages-"));
  execFileSync("node", [path.join(__dirname, "..", "scripts", "build_model_pages.js"), "--out", dir]);
});
after(() => fs.rmSync(dir, {recursive: true, force: true}));

const pageOf = (slug) => fs.readFileSync(path.join(dir, "auto", slug, "index.html"), "utf8");
// model pages (not brand pages): the ones with the row of key numbers
function modelSlugs() {
  const sitemap = fs.readFileSync(path.join(dir, "sitemap.xml"), "utf8");
  return [...sitemap.matchAll(/\/auto\/([^/<]+)\/<\/loc>/g)].map((m) => m[1]).filter((s) => /class="kpis"/.test(pageOf(s)));
}
const scripts = (html) => [...html.matchAll(/<script(?: [^>]*)?>([\s\S]*?)<\/script>/g)].map((m) => ({tag: m[0], code: m[1]}));

describe("сторінки моделей: поділитися і підрахунок", () => {
  it("скрипт сторінки — правильний JavaScript і стоїть після лічильника", () => {
    const html = pageOf(modelSlugs()[0]);
    const all = scripts(html);
    const gc = all.findIndex((s) => /data-goatcounter/.test(s.tag));
    const own = all.findIndex((s) => /fromshare\//.test(s.code));
    assert.ok(gc >= 0, "немає лічильника");
    assert.ok(own > gc, "скрипт підрахунку має йти після тегу лічильника");
    assert.doesNotThrow(() => new vm.Script(all[own].code));
    assert.match(all[own].code, /\?s=page/);
  });

  it("кнопка «Поділитися» є на кожній сторінці моделі", () => {
    const withLead = modelSlugs();
    assert.ok(withLead.length > 500, "замало сторінок моделей: " + withLead.length);
    const missing = withLead.filter((s) => !/<button type="button" class="btn" data-share="[^"]+">/.test(pageOf(s)));
    assert.deepEqual(missing.slice(0, 5), []);
  });
});
