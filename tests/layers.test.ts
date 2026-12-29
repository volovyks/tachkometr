// The layers of the site's code (docs/development.md): data ← logic ← store ← ui. A layer may import only what is to its left,
// so the calculation works without a page and can be read, tested and reused on its own.
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { describe, it } from "node:test";
import { readText, ROOT } from "../scripts/lib/site.ts";

const MAY_IMPORT = {
  "data/": ["data/", "types.ts"],
  "logic/": ["logic/", "types.ts"],
  "store.ts": ["data/", "logic/", "types.ts"]
};
const PAGE = /\b(document|window|location|navigator)\b/;

const files = readdirSync(join(ROOT, "src/js"), { recursive: true, encoding: "utf8" }).filter((file) =>
  file.endsWith(".ts")
);
const codeOf = (file: string) => readText(`src/js/${file}`).replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, "");

describe("layers", () => {
  for (const [layer, allowed] of Object.entries(MAY_IMPORT)) {
    const own = files.filter((file) => file.startsWith(layer));
    it(`${layer} imports only ${allowed.join(" and ")}`, () => {
      assert.ok(own.length, "no such files");
      for (const file of own) {
        for (const [, address] of codeOf(file).matchAll(/from "([^"]+)"/g)) {
          const imported = normalize(join(dirname(file), address));
          assert.ok(
            allowed.some((name) => imported.startsWith(name)),
            `${file} imports ${imported}`
          );
        }
      }
    });
    it(`${layer} does not touch the page`, () => {
      for (const file of own) assert.doesNotMatch(codeOf(file), PAGE, file);
    });
  }
});
