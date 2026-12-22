// Addresses made of a car's data: its page on this site and its listings on AUTO.RIA.
import { fullBrandName } from "./brands.js";

// ---- model pages: auto/<model>/, static pages for search engines and link previews (scripts/build_model_pages.js) ----
// An address never changes once it is published: search engines and shared links point to it.

/** Ukrainian letters in Latin: the national transliteration. */
const LATIN = {
  а: "a",
  б: "b",
  в: "v",
  г: "h",
  ґ: "g",
  д: "d",
  е: "e",
  є: "ye",
  ж: "zh",
  з: "z",
  и: "y",
  і: "i",
  ї: "yi",
  й: "y",
  к: "k",
  л: "l",
  м: "m",
  н: "n",
  о: "o",
  п: "p",
  р: "r",
  с: "s",
  т: "t",
  у: "u",
  ф: "f",
  х: "kh",
  ц: "ts",
  ч: "ch",
  ш: "sh",
  щ: "shch",
  ь: "",
  ю: "yu",
  я: "ya",
  "’": "",
  "'": ""
};

function slug(text) {
  return text
    .toLowerCase()
    .replace(/[а-яієїґ’']/g, (letter) => LATIN[letter] ?? letter)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/\+/g, " plus ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export const brandSlug = (brand) => slug(fullBrandName(brand));
export const modelSlug = ({ brand, model }) => slug(`${fullBrandName(brand)} ${model}`);

/** The model page with this version picked. mark: a tag that counts visits from shared links. */
export function modelPageUrl(car, site, mark) {
  return `${site}auto/${modelSlug(car)}/?car=${encodeURIComponent(car.id)}${mark ? `&s=${mark}` : ""}`;
}

// ---- AUTO.RIA ----

const RIA = "https://auto.ria.com/uk";
const RIA_FUEL_ID = { petrol: 1, diesel: 2, petrolOrGas: 4, hybrid: 5, ev: 6, petrolOrMethane: 8, phev: 10 };
const RIA_FUEL = {
  petrol: [RIA_FUEL_ID.petrol, RIA_FUEL_ID.petrolOrGas, RIA_FUEL_ID.petrolOrMethane], // gas is often fitted later
  lpg: [RIA_FUEL_ID.petrolOrGas],
  diesel: [RIA_FUEL_ID.diesel],
  hybrid: [RIA_FUEL_ID.hybrid],
  phev: [RIA_FUEL_ID.phev],
  ev: [RIA_FUEL_ID.ev]
};
const RIA_MANUAL = [1];
const RIA_AUTOMATIC = [2, 3, 4, 5]; // automatic, tiptronic, robot, CVT: sellers mix them up
const RIA_ALL_WHEEL_DRIVE = 1;
const LITRE_CC = 1000;
const LITRE_GAP = 0.05; // engine sizes on AUTO.RIA are in tenths of a litre

// models AUTO.RIA had no search ids for when the catalog was matched; checked by hand in December 2026
const RIA_PAGES = {
  "Audi RS": "audi/rs3",
  "BYD Leopard": "byd/leopard-3",
  "Chery Arrizo": "chery/arrizo-8",
  "Geely Galaxy": "geely/galaxy-e5",
  "GWM Poer": "great-wall/poer",
  "Lancia Ypsilon Elettrica": "lancia/ypsilon"
};
const NOT_ON_RIA = ["Exeed", "Jaecoo", "Omoda", "Wey"];

function riaPageLink({ brand, model, year }) {
  if (NOT_ON_RIA.includes(brand)) return [];
  const page = RIA_PAGES[`${brand} ${model}`];
  const text = page ? "Оголошення на AUTO.RIA" : `Усі ${brand} ${year} на AUTO.RIA`;
  return [{ url: `${RIA}/car/${page ?? brandSlug(brand)}/year/${year}/`, text }];
}

/**
 * Two searches: this version, and the whole model of that year, because an exact version is often not on sale.
 * Power and modification are left out: many sellers leave them empty, and their listings would drop out.
 */
export function riaLinks(car) {
  if (!car.ria) return riaPageLink(car);
  const [brandId, modelId, generationIds] = car.ria.split("."); // "brand.model.generation;generation"
  const scope = "all[0].any[0]";
  const list = (name, values) => values.map((value, i) => `${name}[${i}]=${value}`);
  const model = [
    `${scope}.brand=${brandId}`,
    `${scope}.any[0].model=${modelId}`,
    ...list(`${scope}.year`, [car.year, car.year])
  ];
  const generations = generationIds.split(";").filter(Boolean);
  const version = generations.map((id, i) => `${scope}.any[0].any[${i}].generation=${id}`);
  version.push(...list("fuel", RIA_FUEL[car.fuel]));
  if (car.gearbox === "manual") version.push(...list("gearbox", RIA_MANUAL));
  if (["auto", "robot", "cvt"].includes(car.gearbox)) version.push(...list("gearbox", RIA_AUTOMATIC));
  if (car.fuel !== "ev" && car.engineCc > 0) {
    const litres = Number((car.engineCc / LITRE_CC).toFixed(1));
    version.push(...list("engine_volume", [(litres - LITRE_GAP).toFixed(2), (litres + LITRE_GAP).toFixed(2)]));
  }
  if (car.drive === "AWD") version.push(...list("drive", [RIA_ALL_WHEEL_DRIVE]));
  const modelUrl = `${RIA}/search/?search_type=1&category=1&${model.join("&")}`;
  return [
    { url: `${modelUrl}&${version.join("&")}`, text: "Ця версія на AUTO.RIA" },
    { url: modelUrl, text: `Усі ${car.brand} ${car.model} ${car.year}` }
  ];
}
