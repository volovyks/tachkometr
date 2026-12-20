// The test copy of the site (scripts/mark_env.py, develop → dev.tachkometr.com.ua): visits there must never reach the
// real statistics. Builds the main page, the model pages and the ranking exactly as env-deploy.yml does and checks that
// no page still sends visits to tachkometr.goatcounter.com.
"use strict";
const {describe, it} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const {execFileSync} = require("child_process");
const {ROOT, SITE_DIR} = require("./lib/model");

const HOST = "dev.tachkometr.com.ua";
function build(counter) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "env-"));
  for (const f of ["index.html", "robots.txt"]) fs.copyFileSync(path.join(SITE_DIR, f), path.join(out, f));
  const base = ["--out", out, "--base", "https://" + HOST + "/"];
  execFileSync(process.execPath, [path.join(ROOT, "scripts", "build_model_pages.js"), ...base]);
  execFileSync(process.execPath, [path.join(ROOT, "scripts", "build_rating.js"), ...base]);
  const args = [path.join(ROOT, "scripts", "mark_env.py"), out, "--env", "develop", "--host", HOST, "--version", "develop · test"];
  execFileSync("python3", counter ? [...args, "--goatcounter", counter] : args);
  const read = rel => fs.readFileSync(path.join(out, rel), "utf8");
  return {read, pages: ["index.html", "auto/index.html", "auto/skoda/index.html", "auto/skoda-octavia/index.html", "rating/index.html"]};
}

describe("the test copy of the site does not count visits in the real stats", () => {
  it("without a separate counter it does not count at all", () => {
    const {read, pages} = build("");
    for (const p of pages) {
      const html = read(p);
      assert.ok(!/location\.hostname\s*===/.test(html), p + ": the address check is still there, the counter will turn on");
      assert.ok(!/<script[^>]*data-goatcounter=/.test(html), p + ": the counter tag is still there");
    }
  });
  it("with a separate counter it sends only to it", () => {
    const {read, pages} = build("tachkometr-dev");
    for (const p of pages) {
      const html = read(p);
      assert.ok(!html.includes("tachkometr.goatcounter.com"), p + ": sends to the real stats");
      assert.ok(html.includes("tachkometr-dev.goatcounter.com"), p + ": no separate counter");
    }
  });
});
