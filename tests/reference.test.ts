// Reference cars: 20 real cars (every fuel, new and old, with the luxury tax, estimated by class) and 4 drivers. The inputs
// are frozen in tests/fixtures/, so a number changes only when a formula changes.
// Changed a formula on purpose? node tests/update-reference.ts, look at git diff and commit it with the change.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readJson } from "../scripts/lib/site.ts";
import { countReference, DRIVERS, FIELDS, REFERENCE } from "./lib/reference.ts";

const TOLERANCE = 0.5; // dollars
const expected: ReturnType<typeof countReference> = readJson(REFERENCE);
const counted = countReference();

describe("reference cars", () => {
  it("the set of cars is the same", () => assert.deepEqual(Object.keys(counted), Object.keys(expected)));
  for (const [id, car] of Object.entries(expected)) {
    describe(car.name, () => {
      for (const driver of Object.keys(DRIVERS)) {
        it(driver, () => {
          const [now, before] = [counted[id][driver], car[driver]];
          const moved = FIELDS.filter((field) => Math.abs(now[field] - before[field]) > TOLERANCE);
          assert.deepEqual(
            moved.map((field) => `${field}: ${before[field]} → ${now[field]}`),
            []
          );
        });
      }
    });
  }
});
