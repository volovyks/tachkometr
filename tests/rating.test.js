// The ranking page (scripts/build_rating.js): builds without errors from the live data and shows every section.
"use strict";
const {describe, it} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const {execFileSync} = require("child_process");
const {ROOT} = require("./lib/model");

describe("cost-of-owning ranking", () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "rating-"));
  execFileSync(process.execPath, [path.join(ROOT, "scripts", "build_rating.js"), "--out", out]);
  const html = fs.readFileSync(path.join(out, "rating", "index.html"), "utf8");
  it("all sections are in place", () => {
    for (const id of ["budget", "popular", "trap", "fuel", "how"]) assert.ok(html.includes(`id="${id}"`), id);
  });
  it("every budget has cars, and amounts have no NaN", () => {
    assert.equal((html.match(/<h3>(до|\$)[^<]*<\/h3>/g) || []).length, 5);
    assert.ok(!/NaN|undefined/.test(html));
  });
  it("without model pages, rows lead to the app's cards", () => assert.ok(html.includes('href="../#car=')));
  it("the model page and sitemap.xml are used when they exist", () => {
    const out2 = fs.mkdtempSync(path.join(os.tmpdir(), "rating-"));
    fs.mkdirSync(path.join(out2, "auto", "daewoo-matiz"), {recursive: true});
    fs.writeFileSync(path.join(out2, "auto", "daewoo-matiz", "index.html"), "");
    fs.writeFileSync(path.join(out2, "sitemap.xml"), "<urlset>\n</urlset>\n");
    execFileSync(process.execPath, [path.join(ROOT, "scripts", "build_rating.js"), "--out", out2]);
    assert.ok(fs.readFileSync(path.join(out2, "rating", "index.html"), "utf8").includes('href="../auto/daewoo-matiz/?car='));
    assert.match(fs.readFileSync(path.join(out2, "sitemap.xml"), "utf8"), /<loc>[^<]*rating\/<\/loc>/);
  });
});
