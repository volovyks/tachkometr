// Addresses of the model pages (auto/<model>/, built by scripts/build_model_pages.js with modelSlug from js/main.js).
// A shared car link points at its model page, so two models must never get one address, and an address
// must not change when a version is added: it depends only on the brand and the model.
"use strict";
const {describe, it} = require("node:test");
const assert = require("node:assert/strict");
const {loadModel} = require("./lib/model");

const m = loadModel();
const {modelSlug, brandSlug, modelPageUrl} = m.api;

describe("model page addresses", () => {
  it("Latin letters, digits and hyphens", () => {
    const bad = [...new Set(m.cars.map(c => modelSlug(c)))].filter(s => !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s));
    assert.deepEqual(bad, []);
  });
  it("every model has its own address, different from the brand's", () => {
    const byslug = new Map();
    m.cars.forEach(c => {
      const k = c.brand + "|" + c.model, s = modelSlug(c);
      if (!byslug.has(s)) byslug.set(s, new Set());
      byslug.get(s).add(k);
    });
    const clash = [...byslug].filter(([, ks]) => ks.size > 1).map(([s, ks]) => s + ": " + [...ks].join(", "));
    assert.deepEqual(clash, []);
    const brands = new Set(m.cars.map(c => brandSlug(c.brand)));
    assert.deepEqual([...byslug.keys()].filter(s => brands.has(s)), []);
  });
  it("names people search for, and Ukrainian letters", () => {
    assert.equal(modelSlug({brand: "VW", model: "Passat"}), "volkswagen-passat");
    assert.equal(modelSlug({brand: "Mercedes", model: "E-Class"}), "mercedes-benz-e-class");
    assert.equal(modelSlug({brand: "Citroën", model: "C-Elysée"}), "citroen-c-elysee");
    assert.equal(modelSlug({brand: "ZAZ", model: "1103 Славута"}), "zaz-1103-slavuta");
    assert.equal(modelSlug({brand: "Nissan", model: "Qashqai+2"}), "nissan-qashqai-plus-2");
  });
  it("a link to the page with a version and a share mark", () => {
    const c = m.byId("octavia4-22");
    assert.match(modelPageUrl(c, "car"), /auto\/skoda-octavia\/\?car=octavia4-22&s=car$/);
    assert.match(modelPageUrl(c), /auto\/skoda-octavia\/\?car=octavia4-22$/);
  });
});
