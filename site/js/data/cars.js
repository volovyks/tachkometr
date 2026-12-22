// The car catalog: reads cars.min.json (packed by scripts/build_site_data.py) or cars.csv into car objects.
// What each column means: data/SCHEMA.md.

const TEXTS = {
  id: "id",
  name: "name",
  brand: "brand",
  model: "model",
  generation: "generation",
  modification: "modification",
  fuel: "fuel",
  body: "body",
  size: "size",
  drive: "drive",
  gearbox: "gearbox",
  engine: "engine",
  range_standard: "rangeStandard",
  ria: "ria",
  notes: "note"
};
const NUMBERS = {
  year: "year",
  price_usd: "price",
  new_price_usd: "newPrice", // in a showroom; 0 when it is not sold new
  depreciation_pct_per_year: "depreciation",
  fuel_use_per_100km: "use", // litres, or kWh for an electric car
  phev_kwh_per_100km: "electricUse",
  phev_electric_share_pct: "electricShare",
  repairs_usd: "repairs",
  engine_cc: "engineCc",
  lux_tax_max_age: "luxTaxMaxAge",
  hp: "hp",
  accel_0_100_s: "acceleration",
  battery_kwh: "battery",
  range_km: "range",
  range_official_km: "officialRange",
  clearance_mm: "clearance",
  seats: "seats",
  length_m: "lengthM"
};
const PRICE_NOTES = {
  "ria-fuel": "за пальним, без поділу за об’ємом",
  "ria-other-fuel": "оцінка з ціни іншого пального",
  "ria-model-year": "за моделлю і роком"
};

/** Rows of a CSV text. Fields are cut out with indexOf and slice, not letter by letter: about 4× faster on 6 MB. */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let at = 0;
  while (at < text.length) {
    let field = "";
    if (text[at] === '"') {
      let from = at + 1;
      let quote = text.indexOf('"', from);
      while (text[quote + 1] === '"') {
        field += text.slice(from, quote + 1); // "" inside a quoted field is one quote
        from = quote + 2;
        quote = text.indexOf('"', from);
      }
      field += text.slice(from, quote);
      at = quote + 1;
    } else {
      const start = at;
      while (at < text.length && text[at] !== "," && text[at] !== "\n") at++;
      field = text.slice(start, at);
    }
    row.push(field);
    if (text[at] !== ",") {
      rows.push(row);
      row = [];
    }
    at++;
  }
  return rows;
}

/** A table is { count, value(column, row) }: the same for both files. */
export function csvTable(text) {
  const [head, ...rows] = parseCsv(text);
  const columns = new Map(head.map((name, i) => [name, i]));
  return { count: rows.length, value: (column, row) => rows[row][columns.get(column)] };
}

const PACKED_FORMAT = 1; // scripts/build_site_data.py writes it

export function packedTable({ format, rows: count, cols }) {
  if (format !== PACKED_FORMAT) throw new Error("cars.min.json: unknown format");
  const readers = {};
  for (const [name, { n: numbers, d: dictionary, i: indexes, s: strings, x: exceptions }] of Object.entries(cols)) {
    if (dictionary) readers[name] = (row) => dictionary[indexes[row]];
    else readers[name] = (row) => (numbers ?? strings ?? exceptions)?.[row];
  }
  const value = (column, row) => readers[column]?.(row);
  // a name left out of the file is "<brand> <model> <modification> (<generation>)"
  const fullName = (row) => {
    const generation = value("generation", row);
    const words = [value("brand", row), value("model", row), value("modification", row)].filter(Boolean);
    return words.join(" ") + (generation ? ` (${generation})` : "");
  };
  return { count, value: (column, row) => value(column, row) ?? (column === "name" ? fullName(row) : "") };
}

const NOMINATIVE_ENDINGS = { 1: "ше", 2: "ге", 3: "тє", 7: "ме", 8: "ме" };
const nominativeEnding = (number) => (/1\d$/.test(number) ? "те" : (NOMINATIVE_ENDINGS[number.at(-1)] ?? "те"));

/** AUTO.RIA names generations in the genitive («1-го покоління»); on the site they stand alone: «1-ше покоління». */
function nominative(text) {
  return text.replace(/(\d+)-го покоління/g, (_, number) => `${number}-${nominativeEnding(number)} покоління`);
}

function readCar({ value }, row) {
  const car = { starred: false, tags: [] };
  for (const [column, key] of Object.entries(TEXTS)) car[key] = value(column, row) ?? "";
  for (const [column, key] of Object.entries(NUMBERS)) car[key] = Number(value(column, row)) || 0;
  car.name = nominative(car.name);
  car.generation = nominative(car.generation);
  car.priceChecked = Boolean(value("price_checked", row)); // against listings
  car.estimated = value("costs_estimated", row) === "yes"; // use, repairs and depreciation by class, not by hand
  car.priceNote = PRICE_NOTES[value("price_source", row)] ?? "";
  return car;
}

export function readCars(table) {
  return Array.from({ length: table.count }, (_, row) => readCar(table, row));
}
