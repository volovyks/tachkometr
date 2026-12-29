// What every page builder and test needs: the site's files, its address and its catalog with costs.
import type { DefaultsFile } from "../../src/js/types.ts";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { csvTable, readCars } from "../../src/js/data/cars.ts";
import { readDefaults } from "../../src/js/data/defaults.ts";
import { initStore } from "../../src/js/store.ts";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
/** The files the site serves. */
export const SITE_DIR = join(ROOT, "site");
/** The built site (scripts/build_site.py): what is really served. */
export const BUILD_DIR = join(ROOT, "_site");

export const readText = (path: string) => readFileSync(resolve(ROOT, path), "utf8");
export const readJson = (path: string) => JSON.parse(readText(path));

export function writeText(path: string, text: string) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

/** The variables of tokens.css, for a picture drawn from HTML. */
export const colorTokens = () => readText("site/css/tokens.css").match(/:root \{[^}]*\}/)![0];

/** The value of a command line option: --out DIR */
export function option(name: string, usual: string) {
  const at = process.argv.indexOf(name);
  return at < 0 ? usual : process.argv[at + 1];
}

const GITHUB_PAGES = "https://volovyks.github.io/tachkometr/";

/** The public address, with a slash at the end: the domain in CNAME (GitHub Pages reads the same file), unless --base says another. */
export function siteAddress() {
  const domainFile = join(SITE_DIR, "CNAME");
  const usual = existsSync(domainFile) ? `https://${readFileSync(domainFile, "utf8").trim()}/` : GITHUB_PAGES;
  return option("--base", usual).replace(/\/?$/, "/");
}

const HASH_LENGTH = 8;

/** A file of the built site with its version mark, as scripts/stamp_assets.py puts them into index.html. */
export function versioned(file: string) {
  const hash = createHash("sha256")
    .update(readFileSync(join(BUILD_DIR, file)))
    .digest("hex");
  return `${file}?v=${hash.slice(0, HASH_LENGTH)}`;
}

/**
 * Fills the store (src/js/store.ts) as the site does when it opens: every car gets its cost with the usual settings.
 * Tests pass frozen data and a fixed day.
 */
export function openCatalog({
  defaults = readJson("site/defaults.json"),
  csv = readText("site/cars.csv"),
  today
}: { defaults?: DefaultsFile; csv?: string; today?: string } = {}) {
  initStore({
    cars: readCars(csvTable(csv)),
    defaults: readDefaults(defaults, today ? new Date(today) : undefined)
  });
}
