// The catalog summed up by models, for the static pages: costs with the usual settings, generations, versions.
import type { Car } from "../../src/js/types.ts";
import { brandSlug, modelSlug } from "../../src/js/data/links.ts";
import { fullBrandName } from "../../src/js/data/brands.ts";
import { groupBy, median, minBy } from "../../src/js/logic/numbers.ts";
import { groupByModel } from "../../src/js/logic/versions.ts";
import { costOf, popularityOf, state } from "../../src/js/store.ts";

export const totalOf = (car: Car) => costOf(car).total;
const lowest = <Item>(items: Item[], valueOf: (item: Item) => number) => Math.min(...items.map(valueOf));
const highest = <Item>(items: Item[], valueOf: (item: Item) => number) => Math.max(...items.map(valueOf));

const costRange = (cars: Car[]) => ({ from: lowest(cars, totalOf), to: highest(cars, totalOf) });
const priceRange = (cars: Car[]) => ({ from: lowest(cars, (car) => car.price), to: highest(cars, (car) => car.price) });
const newest = (cars: Car[]) => minBy(cars, (car) => -car.year);

/** The same modification over the years is one line on a page. */
function versionsOf(cars: Car[]) {
  const groups = groupBy(cars, (car) => [car.modification || car.engine, car.fuel, car.gearbox].join("|"));
  return [...groups.values()]
    .map((group) => ({
      example: group[0],
      newest: newest(group),
      cars: group,
      cost: costRange(group),
      price: priceRange(group)
    }))
    .sort((a, b) => a.cost.from - b.cost.from);
}

function generationsOf(cars: Car[]) {
  const lastYear = ({ cars: group }: { cars: Car[] }) => highest(group, (car) => car.year);
  const firstYear = ({ cars: group }: { cars: Car[] }) => lowest(group, (car) => car.year);
  return [...groupBy(cars, (car) => car.generation)]
    .map(([name, group]) => ({ name, cars: group, versions: versionsOf(group), cost: costRange(group) }))
    .sort((a, b) => lastYear(b) - lastYear(a) || firstYear(b) - firstYear(a));
}

function summary(cars: Car[]) {
  const typicalCost = median(cars.map(totalOf));
  const example = minBy(cars, (car) => Math.abs(totalOf(car) - typicalCost)); // the car the page talks about
  return {
    brand: example.brand,
    model: example.model,
    name: `${fullBrandName(example.brand)} ${example.model}`,
    slug: modelSlug(example),
    cars,
    example,
    cheapest: minBy(cars, totalOf),
    typicalCost,
    cost: costRange(cars),
    price: priceRange(cars),
    fuels: [...new Set(cars.map((car) => car.fuel))],
    generations: generationsOf(cars),
    popularity: popularityOf(example)
  };
}

export type Model = ReturnType<typeof summary>;
export type Generation = Model["generations"][number];
export type Version = Generation["versions"][number];

/** Every model, the most listed on AUTO.RIA first. */
export function allModels() {
  return [...groupByModel(state.cars).values()]
    .map(summary)
    .sort((a, b) => b.popularity - a.popularity || a.name.localeCompare(b.name));
}

const SIMILAR_COUNT = 6;
const SIMILAR_COST = 0.25; // no further than this share from the model's cost

export function similarModels(model: Model, models: Model[]) {
  const isSimilar = ({ example, typicalCost }: Model) =>
    example.body === model.example.body &&
    example.size === model.example.size &&
    Math.abs(typicalCost / model.typicalCost - 1) < SIMILAR_COST;
  return models.filter((other) => other !== model && isSimilar(other)).slice(0, SIMILAR_COUNT);
}

/** Two pages at one address would overwrite each other. */
export function checkAddresses(models: Model[]) {
  const slugs = [...models.map(({ slug }) => slug), ...new Set(models.map(({ brand }) => brandSlug(brand)))];
  const repeated = slugs.filter((slug, at) => slugs.indexOf(slug) !== at);
  if (repeated.length) throw new Error(`Several pages with one address: ${repeated.join(", ")}`);
}
