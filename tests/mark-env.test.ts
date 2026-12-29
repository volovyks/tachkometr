// The test copy of the site (scripts/mark_env.py, develop → dev.tachkometr.com.ua): visits there must never reach the real
// statistics. Builds the copy as env-deploy.yml does and checks that nothing in it counts for the public site.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { run, temporarySite } from "./lib/build.ts";

const HOST = "dev.tachkometr.com.ua";
const REAL_COUNTER = "tachkometr.goatcounter.com";
const TEST_COUNTER = "tachkometr-dev";
const PAGES = [
  "index.html",
  "auto/index.html",
  "auto/skoda/index.html",
  "auto/skoda-octavia/index.html",
  "rating/index.html"
];
const COUNTER_MODULE = "js/ui/analytics.js";

function buildCopy(...options: string[]) {
  const { dir, read } = temporarySite(["index.html", "robots.txt", "js"]);
  const address = ["--out", dir, "--base", `https://${HOST}/`];
  run("node", "build_model_pages.ts", ...address);
  run("node", "build_rating.ts", ...address);
  run("python3", "mark_env.py", dir, "--env", "develop", "--host", HOST, "--version", "develop · test", ...options);
  return { read, code: read(COUNTER_MODULE) };
}

describe("the test copy of the site does not count visits in the real statistics", () => {
  it("without a counter of its own it does not count at all", () => {
    const { code } = buildCopy();
    assert.match(code, /PUBLIC_HOST = ""/);
  });
  it("with a counter of its own it sends only there", () => {
    const { code } = buildCopy("--goatcounter", TEST_COUNTER);
    assert.ok(code.includes(`PUBLIC_HOST = "${HOST}"`));
    assert.ok(!code.includes(REAL_COUNTER));
    assert.ok(code.includes(`${TEST_COUNTER}.goatcounter.com`));
  });
  it("every page has the label and is closed to search engines; no page has a counter in it", () => {
    const { read } = buildCopy();
    for (const page of PAGES) {
      const html = read(page);
      assert.ok(html.includes("data-env-label"), `${page}: no label`);
      assert.ok(html.includes('content="noindex, nofollow"'), `${page}: open to search engines`);
      assert.doesNotMatch(html, /gc\.zgo\.at|goatcounter\.com\/count/, `${page}: counts by itself`);
    }
  });
});
