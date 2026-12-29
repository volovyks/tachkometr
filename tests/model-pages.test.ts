// The model pages (scripts/build_model_pages.ts). Shared links and search engines point at them, so an address must never
// change: it depends only on the brand and the model. The page's own script is checked in tests/ui/model-page.spec.ts.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { openCatalog } from "../scripts/lib/site.ts";
import { brandSlug, modelPageUrl, modelSlug } from "../src/js/data/links.ts";
import { carById, state } from "../src/js/store.ts";
import { modelKey } from "../src/js/logic/versions.ts";
import { shareCarText } from "../src/js/ui/share-text.ts";
import { run, temporarySite } from "./lib/build.ts";

openCatalog();

describe("model page addresses", () => {
  const slugs = new Map(state.cars.map((car) => [modelKey(car), modelSlug(car)]));
  it("have only Latin letters, digits and hyphens", () =>
    assert.deepEqual(
      [...slugs.values()].filter((slug) => !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)),
      []
    ));
  it("are different for every model and brand", () => {
    const brands = new Set(state.cars.map(({ brand }) => brandSlug(brand)));
    assert.equal(new Set([...slugs.values(), ...brands]).size, slugs.size + brands.size);
  });
  it("use names people search for, and Ukrainian letters", () => {
    const EXPECTED = [
      ["VW", "Passat", "volkswagen-passat"],
      ["Mercedes", "E-Class", "mercedes-benz-e-class"],
      ["Citroën", "C-Elysée", "citroen-c-elysee"],
      ["ZAZ", "1103 Славута", "zaz-1103-slavuta"],
      ["Nissan", "Qashqai+2", "nissan-qashqai-plus-2"]
    ];
    for (const [brand, model, slug] of EXPECTED) assert.equal(modelSlug({ brand, model }), slug);
  });
  it("carry the version and the share mark", () => {
    const car = carById("octavia4-22")!;
    assert.equal(modelPageUrl(car, "/", "car"), "/auto/skoda-octavia/?car=octavia4-22&s=car");
    assert.equal(modelPageUrl(car, "/"), "/auto/skoda-octavia/?car=octavia4-22");
  });
});

describe("model pages", () => {
  const { dir, read } = temporarySite();
  run("node", "build_model_pages.ts", "--out", dir);
  const pageOf = (slug: string) => read(`auto/${slug}/index.html`);

  it("a link to a version shows the same sum as the message from the site", () => {
    for (const id of ["octavia4-22", "skoda-octavia-2-ho-pokolinnia-a5--14-benzyn-2008", "egolf15-14"]) {
      const car = carById(id)!;
      const [, json] = pageOf(modelSlug(car)).match(/id="sent-data">([^<]*)</)!;
      const [, sum] = JSON.parse(json)[id];
      assert.match(sum, /^≈[\d\u00A0]+\u00A0грн на місяць$/);
      assert.ok(shareCarText(car).includes(sum), `${id}: «${sum}» on the page, «${shareCarText(car)}» in the message`);
    }
  });
  it("every model has a page with «Поділитися», without NaN", () => {
    const slugs = new Set(state.cars.map(modelSlug));
    assert.ok(slugs.size > 500, `only ${slugs.size} models`);
    for (const slug of slugs) {
      const html = pageOf(slug);
      assert.match(html, /<button type="button" class="btn share" data-share="[^"]+">/, slug);
      assert.doesNotMatch(html, /NaN|undefined/, slug);
    }
  });
  it("sitemap.xml lists every model page", () => {
    const listed = [...read("sitemap.xml").matchAll(/\/auto\/([^/<]+)\/<\/loc>/g)].map(([, slug]) => slug);
    for (const car of state.cars) assert.ok(listed.includes(modelSlug(car)), car.id);
  });
});
