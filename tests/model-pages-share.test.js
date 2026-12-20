// «Поділитися» on the model pages (scripts/build_model_pages.js): the page's script is valid JavaScript and counts
// shared links, and the button is on every model page. What the script does in a browser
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
  it("скрипт сторінки — правильний JavaScript і рахує поширення", () => {
    const own = scripts(pageOf(modelSlugs()[0])).filter((x) => /fromshare\//.test(x.code));
    assert.equal(own.length, 1);
    assert.doesNotThrow(() => new vm.Script(own[0].code));
    for (const re of [/\?s=page/, /fromshare\/page\//, /shared\/page-copy\//, /count\.v5\.js/]) assert.match(own[0].code, re);
  });

  it("посилання на версію показує ту саму суму, що й повідомлення з застосунку", () => {
    const {loadModel} = require("./lib/model");
    const m = loadModel();
    for (const id of ["octavia4-22", "skoda-octavia-2-ho-pokolinnia-a5--14-benzyn-2008", "egolf15-14"]) {
      const c = m.byId(id);
      const data = JSON.parse(pageOf(m.api.modelSlug(c)).match(/<script type="application\/json" id="sent-data">([^<]*)<\/script>/)[1]);
      assert.ok(data[id], id + ": немає на сторінці моделі");
      const text = m.api.shareCarText(c);
      assert.ok(text.includes(data[id][1]), id + ": на сторінці «" + data[id][1] + "», у повідомленні «" + text + "»");
      assert.match(data[id][1], /^≈\$[\d\u00A0]+ на рік \(≈[\d\u00A0]+\u00A0грн на місяць\)$/);
    }
  });

  it("кнопка «Поділитися» є на кожній сторінці моделі", () => {
    const withLead = modelSlugs();
    assert.ok(withLead.length > 500, "замало сторінок моделей: " + withLead.length);
    const missing = withLead.filter((s) => !/<button type="button" class="btn" data-share="[^"]+">/.test(pageOf(s)));
    assert.deepEqual(missing.slice(0, 5), []);
  });
});
