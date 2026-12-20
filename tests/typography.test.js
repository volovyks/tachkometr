// styles.css: the type scale stays mobile first. No step of the scale and no fixed font-size
// in the CSS may go under 12px (Material 3 body small, Apple caption 1): smaller text is hard
// to read on a phone. SVG charts are drawn in their own boxes and checked by eye, not here.
"use strict";
const {describe, it} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const css = fs.readFileSync(path.join(__dirname, "..", "site", "styles.css"), "utf8");
const MIN_PX = 12;
const px = (v, unit) => (unit === "rem" ? v * 16 : v);

describe("styles.css typography", () => {
  it(`every step of the --fs-* scale is at least ${MIN_PX} px`, () => {
    const steps = [...css.matchAll(/--(fs-[\w-]+):\s*([\d.]+)(rem|px)/g)];
    assert.ok(steps.length >= 8, "the --fs-* scale was not found");
    for (const [, name, v, unit] of steps) {
      assert.ok(px(+v, unit) >= MIN_PX, `--${name} = ${v}${unit} (${px(+v, unit)} px) is less than ${MIN_PX} px`);
    }
  });
  it(`a fixed font-size in rem or px is at least ${MIN_PX} px`, () => {
    for (const [, v, unit] of css.matchAll(/font-size:\s*([\d.]+)(rem|px)/g)) {
      assert.ok(px(+v, unit) >= MIN_PX, `font-size: ${v}${unit} is less than ${MIN_PX} px`);
    }
  });
});
