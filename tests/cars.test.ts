// Reading cars.csv, the spare of cars.min.json (src/js/data/cars.ts).
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readJson, readText } from "../scripts/lib/site.ts";
import { csvTable, packedTable, readCars } from "../src/js/data/cars.ts";

describe("cars.csv", () => {
  it("fields in quotes keep their commas, quotes and line breaks", () => {
    const { count, value } = csvTable('id,notes\na,"one, ""two""\nthree"\nb,\n');
    assert.equal(count, 2);
    assert.equal(value("notes", 0), 'one, "two"\nthree');
    assert.equal(value("notes", 1), "");
  });
  it("a file cut off inside a field is an error, not an endless loop", () => {
    assert.throws(() => csvTable('id,notes\na,"cut of'), /does not end/);
    assert.throws(() => csvTable('id,notes\na,"cut ""of'), /does not end/);
  });
  it("gives the same cars as cars.min.json", () =>
    assert.deepEqual(
      readCars(csvTable(readText("site/cars.csv"))),
      readCars(packedTable(readJson("site/cars.min.json")))
    ));
});
