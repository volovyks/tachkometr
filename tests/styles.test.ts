// What is easy to break in the styles without noticing.
// The type scale stays mobile first: no text under 12px (Material 3 body small, Apple caption 1), which is hard to read on
// a phone. SVG charts are drawn in their own boxes and checked by eye, not here.
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { describe, it } from "node:test";
import { readText, SITE_DIR } from "../scripts/lib/site.ts";

const css = readdirSync(`${SITE_DIR}/css`)
  .map((file) => readText(`site/css/${file}`))
  .join("\n");
const MIN_PX = 12;
const px = (v: number, unit: string) => (unit === "rem" ? v * 16 : v);

describe("typography", () => {
  it(`every step of the --fs-* scale is at least ${MIN_PX} px`, () => {
    const steps = [...css.matchAll(/--(fs-[\w-]+):\s*([\d.]+)(rem|px)/g)];
    assert.ok(steps.length >= 8, "the --fs-* scale was not found");
    for (const [, name, v, unit] of steps) {
      assert.ok(
        px(Number(v), unit) >= MIN_PX,
        `--${name} = ${v}${unit} (${px(Number(v), unit)} px) is less than ${MIN_PX} px`
      );
    }
  });
  it(`a fixed font-size in rem or px is at least ${MIN_PX} px`, () => {
    for (const [, v, unit] of css.matchAll(/font-size:\s*([\d.]+)(rem|px)/g)) {
      assert.ok(px(Number(v), unit) >= MIN_PX, `font-size: ${v}${unit} is less than ${MIN_PX} px`);
    }
  });
});

describe("vendor pseudo-elements", () => {
  it("those of two browsers never share a rule: each browser would drop the whole rule", () => {
    for (const [selectors] of css.matchAll(/[^{}]+(?=\{)/g))
      assert.ok(
        !(selectors.includes("::-webkit-") && selectors.includes("::-moz-")),
        `split the rule: ${selectors.trim()}`
      );
  });
});
