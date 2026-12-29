// The catalog has a row per version of a car: a model of one year with one engine and gearbox. The site shows models,
// and the card lets one walk between versions: generation, then modification, then year.
import type { Car } from "../types.ts";
import { groupBy } from "./numbers.ts";

export const modelKey = ({ brand, model }: Pick<Car, "brand" | "model">) => `${brand}|${model}`;
export const groupByModel = (cars: Car[]) => groupBy(cars, modelKey);

const modificationOf = (car: Car) => [car.modification, car.fuel, car.hp, car.gearbox, car.drive, car.body].join("|");

export type VersionStep = "generation" | "modification" | "year";

/** The steps of the version picker, in order: each narrows down the versions the next one offers. */
export const VERSION_STEPS: { key: VersionStep; valueOf: (car: Car) => string }[] = [
  { key: "generation", valueOf: (car) => car.generation },
  { key: "modification", valueOf: modificationOf },
  { key: "year", valueOf: (car) => String(car.year) }
];

/** The versions a step offers: those equal to the current car in every step before it. */
export function versionsForStep(versions: Car[], car: Car, stepIndex: number) {
  const before = VERSION_STEPS.slice(0, stepIndex);
  return versions.filter((other) => before.every(({ valueOf }) => valueOf(other) === valueOf(car)));
}

const SAME_MODIFICATION_YEARS = 10; // the same modification is worth a jump of this many years

/** The version to open when a value is picked in a step: as close as possible to the current car. */
export function pickVersion(versions: Car[], car: Car, stepKey: VersionStep, value: string) {
  const stepIndex = VERSION_STEPS.findIndex(({ key }) => key === stepKey);
  const { valueOf } = VERSION_STEPS[stepIndex];
  const picked = versions.filter((other) => valueOf(other) === value);
  const fitting = versionsForStep(picked, car, stepIndex);
  const isKept = (other: Car) => stepKey === "generation" && modificationOf(other) === modificationOf(car);
  const distance = (other: Car) => Math.abs(other.year - car.year) - (isKept(other) ? SAME_MODIFICATION_YEARS : 0);
  return (fitting.length ? fitting : picked).sort((a, b) => distance(a) - distance(b) || a.year - b.year)[0];
}
