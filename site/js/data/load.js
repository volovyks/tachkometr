// Downloads the catalog and defaults.json. index.html starts both downloads before this code arrives (globalThis.__tmEarly).
import { csvTable, packedTable, readCars } from "./cars.js";
import { readDefaults } from "./defaults.js";

async function download(url, started) {
  const response = await (started ?? fetch(url, { cache: "no-cache" }));
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response;
}

async function loadCars(started) {
  try {
    const response = await download("cars.min.json", started);
    return readCars(packedTable(await response.json()));
  } catch {
    const response = await download("cars.csv"); // the same table, not packed
    return readCars(csvTable(await response.text()));
  }
}

async function loadDefaults(started) {
  const response = await download("defaults.json", started);
  return readDefaults(await response.json());
}

export async function loadData() {
  const { cars, defs } = globalThis.__tmEarly ?? {};
  const [catalog, defaults] = await Promise.all([loadCars(cars), loadDefaults(defs)]);
  return { cars: catalog, defaults };
}
