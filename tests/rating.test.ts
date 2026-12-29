// The rating page (scripts/build_rating.ts): builds from the live data and shows every section.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { run, temporarySite } from "./lib/build.ts";

describe("rating", () => {
  const { dir, read } = temporarySite();
  run("node", "build_rating.ts", "--out", dir);
  const html = read("rating/index.html");

  it("all sections are in place", () => {
    for (const id of ["budget", "popular", "trap", "fuel", "how"]) assert.ok(html.includes(`id="${id}"`), id);
  });
  it("every budget has cars, and sums have no NaN", () => {
    assert.equal(html.match(/<h3>(до|\$)[^<]*<\/h3>/g)!.length, 5);
    assert.doesNotMatch(html, /NaN|undefined/);
  });
  it("without model pages, rows lead to the site's cards", () => assert.ok(html.includes('href="../#car=')));
  it("with a model page and sitemap.xml, it uses them", () => {
    const withPages = temporarySite();
    const page = join(withPages.dir, "auto/daewoo-matiz");
    mkdirSync(page, { recursive: true });
    writeFileSync(join(page, "index.html"), "");
    writeFileSync(join(withPages.dir, "sitemap.xml"), "<urlset>\n</urlset>\n");
    run("node", "build_rating.ts", "--out", withPages.dir);
    assert.ok(withPages.read("rating/index.html").includes('href="../auto/daewoo-matiz/?car='));
    assert.match(withPages.read("sitemap.xml"), /<loc>[^<]*rating\/<\/loc>/);
  });
});
