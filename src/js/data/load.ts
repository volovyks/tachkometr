// Downloads the catalog and defaults.json. index.html starts both downloads before this code arrives (globalThis.__tmEarly).
import type { Car, Defaults } from "../types.ts";
import { csvTable, packedTable, readCars } from "./cars.ts";
import { readDefaults } from "./defaults.ts";

declare global {
  var __tmEarly: { cars: Promise<Response>; defs: Promise<Response> } | undefined;
}

/** What the store is filled with. */
export interface SiteData {
  cars: Car[];
  defaults: Defaults;
}

async function download(url: string, started?: Promise<Response>) {
  const response = await (started ?? fetch(url, { cache: "no-cache" }));
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response;
}

async function loadCars(started?: Promise<Response>) {
  try {
    const response = await download("cars.min.json", started);
    return readCars(packedTable(await response.json()));
  } catch {
    const response = await download("cars.csv"); // the same table, not packed
    return readCars(csvTable(await response.text()));
  }
}

async function loadDefaults(started?: Promise<Response>) {
  const response = await download("defaults.json", started);
  return readDefaults(await response.json());
}

export async function loadData(): Promise<SiteData> {
  const { cars, defs } = globalThis.__tmEarly ?? {};
  const [catalog, defaults] = await Promise.all([loadCars(cars), loadDefaults(defs)]);
  return { cars: catalog, defaults };
}
