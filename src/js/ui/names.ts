// How a car is named: in full, by the model, by the version; and the words for its engine.
import type { Car } from "../types.ts";
import { BODIES, FUELS, GEARBOXES } from "../data/labels.ts";
import { LPG } from "../logic/cost.ts";
import { groupBy } from "../logic/numbers.ts";
import { state } from "../store.ts";
import { plainNumber } from "./text.ts";

/** «Skoda Octavia» */
export const modelName = ({ brand, model }: Pick<Car, "brand" | "model">) => `${brand} ${model}`;
/** «Skoda Octavia 2017»; engineLine() goes under it. */
export const modelYearName = (car: Car) => `${modelName(car)} ${car.year}`;
const GEARBOX = /механ|автомат|робот|варіат|dsg|cvt|ст\./i;

/** «1.4 TSI · робот · 150 к.с.», the line under the name in the car card. */
export function engineLine(car: Car) {
  const { modification, engine, fuel, gearbox, hp } = car;
  const name = modification || engine.split(",")[0] || FUELS[fuel];
  const hasGearbox = gearbox && gearbox !== "none" && !GEARBOX.test(name);
  return [name, hasGearbox && GEARBOXES[gearbox].toLowerCase(), hp > 0 && `${hp} к.с.`].filter(Boolean).join(" · ");
}

/** «Skoda Octavia 1.4 TSI (A7) 2017» */
export const fullName = ({ name, year }: Pick<Car, "name" | "year">) => `${name} ${year}`;

type NameOf = (car: Car) => string;

/** Names for one sentence: the shortest that no other of these cars has. Returns a Map: car → name. */
export function shortestNames(cars: Car[]) {
  const variants: NameOf[] = [modelName, modelYearName, ({ name }) => name, fullName];
  const isOnly = (nameOf: NameOf, car: Car) => cars.filter((other) => nameOf(other) === nameOf(car)).length === 1;
  return new Map(cars.map((car) => [car, (variants.find((nameOf) => isOnly(nameOf, car)) ?? fullName)(car)]));
}

/** «Бензин», «Бензин + ГБО» */
export const fuelName = ({ fuel }: Pick<Car, "fuel">) =>
  fuel === "petrol" && state.settings.gbo !== LPG.none ? "Бензин + ГБО" : FUELS[fuel];

/** «150 к.с., 8,4 с» */
export const performanceText = ({ hp, acceleration }: Pick<Car, "hp" | "acceleration">) =>
  [hp > 0 && `${hp} к.с.`, acceleration > 0 && `${plainNumber(acceleration)} с`].filter(Boolean).join(", ");

const isCommonest = <Item>(value: Item, values: Item[]) => {
  const counts = [...groupBy(values, (item) => item).entries()].sort((a, b) => b[1].length - a[1].length);
  return counts[0][0] === value;
};

/**
 * «1.4 TSI · автомат · 150 к.с. · повний привід». What all the siblings share is not repeated: the gearbox is named when it
 * differs, the body when it is not the usual one. A car on its own (no siblings) gets the gearbox too.
 */
export function modificationText(car: Car, siblings = [car]) {
  const { modification, engine, fuel, gearbox, hp, drive, body } = car;
  const gearboxes = new Set(siblings.map((other) => other.gearbox));
  const hasGearbox = gearbox && gearbox !== "none";
  const bodies = siblings.map((other) => other.body);
  return [
    modification || engine.split(",")[0] || FUELS[fuel],
    hasGearbox && (siblings.length === 1 || gearboxes.size > 1) && GEARBOXES[gearbox].toLowerCase(),
    hp > 0 && `${hp} к.с.`,
    drive === "AWD" && "повний привід",
    !isCommonest(body, bodies) && BODIES[body].toLowerCase()
  ]
    .filter(Boolean)
    .join(" · ");
}
