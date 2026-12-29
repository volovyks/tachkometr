// The search of the catalog (src/js/logic/search.ts) on the live cars: what people type must find what the catalog calls it.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { openCatalog } from "../scripts/lib/site.ts";
import { ALIASES, STEMS } from "../src/js/logic/search-words.ts";
import { catalogFilter, state } from "../src/js/store.ts";

openCatalog();

function found(typed: string) {
  state.filter.q = typed;
  return new Set(state.cars.filter(catalogFilter()));
}

/** Everything the second search finds is found by the first one too, and that is not nothing. */
function assertFindsAll(typed: string, inCatalog: string) {
  const [byTyped, byName] = [found(typed), found(inCatalog)];
  assert.ok(byName.size, `«${inCatalog}» finds nothing`);
  const missed = [...byName].filter((car) => !byTyped.has(car));
  assert.equal(missed.length, 0, `«${typed}» misses ${missed.length} of ${byName.size} cars, e.g. ${missed[0]?.id}`);
}

describe("search", () => {
  it("a name in Cyrillic finds what the Latin one finds, also when it has «й»", () => {
    for (const [name, latin] of Object.entries(ALIASES)) assertFindsAll(name, latin);
  });
  it("every form of a word finds what the word itself finds", () => {
    for (const [stem, word] of STEMS) assertFindsAll(stem, word);
  });
  it("accents do not matter", () => {
    assertFindsAll("citroen", "citroën");
    assertFindsAll("Китаи", "Китай");
  });
});
