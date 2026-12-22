// Data that never changes, for tests that must fail only when a formula changes.
import { openCatalog, readJson, readText } from "../../scripts/lib/site.js";

export const FROZEN_DAY = "2026-12-16";
const FIXTURES = "tests/fixtures";

export const frozenDefaults = () => readJson(`${FIXTURES}/defaults-${FROZEN_DAY}.json`);

/** Fills the store with 20 real cars of all kinds and the settings of that day. */
export const openFrozenCatalog = () =>
  openCatalog({ defaults: frozenDefaults(), csv: readText(`${FIXTURES}/reference-cars.csv`), today: FROZEN_DAY });
