// The test copy of the site (scripts/mark_env.py, develop → dev.tachkometr.com.ua): visits there must never reach the real
// statistics. Builds the copy as env-deploy.yml does and checks that nothing in it counts for the public site.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { run, temporarySite } from "./lib/build.js";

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

function buildCopy(...options) {
  const { dir, read } = temporarySite(["index.html", "robots.txt", "js"]);
  const address = ["--out", dir, "--base", `https://${HOST}/`];
  run("node", "build_model_pages.js", ...address);
  run("node", "build_rating.js", ...address);
  run("python3", "mark_env.py", dir, "--env", "develop", "--host", HOST, "--version", "develop · test", ...options);
  return { read, code: read(COUNTER_MODULE) };
}

describe("the test copy of the site does not count visits in the real statistics", () => {
  it("without a counter of its own it does not count at all", () => {
    const { read, code } = buildCopy();
    assert.match(code, /PUBLIC_HOST = ""/);
    assert.doesNotMatch(read("index.html"), /location\.hostname ===/);
  });
  it("with a counter of its own it sends only there", () => {
    const { read, code } = buildCopy("--goatcounter", TEST_COUNTER);
    assert.ok(code.includes(`PUBLIC_HOST = "${HOST}"`));
    for (const text of [read("index.html"), code]) {
      assert.ok(!text.includes(REAL_COUNTER));
      assert.ok(text.includes(`${TEST_COUNTER}.goatcounter.com`));
    }
  });
  it("every page has the label and is closed to search engines; no page has a counter in it", () => {
    const { read } = buildCopy();
    for (const page of PAGES) {
      const html = read(page);
      assert.ok(html.includes("data-env-label"), `${page}: no label`);
      assert.ok(html.includes('content="noindex, nofollow"'), `${page}: open to search engines`);
      if (page !== "index.html") assert.doesNotMatch(html, /goatcounter/, page);
    }
  });
});
