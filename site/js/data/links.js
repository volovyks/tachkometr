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
  if (NOT_ON_RIA.includes(brand)) return null;
  const page = RIA_PAGES[`${brand} ${model}`];
  const text = page ? "Оголошення на AUTO.RIA" : `Усі ${brand} ${year} на AUTO.RIA`;
  return { url: `${RIA}/car/${page ?? brandSlug(brand)}/year/${year}/`, text };
}

/** All listings of the model of that year: an exact version is often not on sale. */
export function riaLink(car) {
  if (!car.ria) return riaPageLink(car);
  const [brandId, modelId] = car.ria.split("."); // "brand.model.generation;generation"
  const scope = "all[0].any[0]";
  const query = [
    "search_type=1",
    "category=1",
    `${scope}.brand=${brandId}`,
    `${scope}.any[0].model=${modelId}`,
    `${scope}.year[0]=${car.year}`,
    `${scope}.year[1]=${car.year}`
  ];
  return { url: `${RIA}/search/?${query.join("&")}`, text: `Усі ${car.brand} ${car.model} ${car.year} на AUTO.RIA` };
}
