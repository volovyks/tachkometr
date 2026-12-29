// «Схожі авто» in the card: the same body at a similar price, then similar length, power and acceleration.
import type { Car, Fuel } from "../types.ts";
import { sum } from "./numbers.ts";
import { modelKey } from "./versions.ts";

const PLUG: Partial<Record<Fuel, string>> = { ev: "ev", phev: "phev" }; // the other fuels count as one group

// how much each difference counts; chosen by eye on popular models
const NEAR_PRICE = Math.log(1.3); // within ±30%
const WEIGHT = { price: 6, farPrice: 4, length: 16, power: 2, acceleration: 1.5, seats: 1, plug: 0.4 };
const UNKNOWN = { power: 0.5, acceleration: 0.4 }; // when the catalog has no figure for one of the cars

/** How many times one number is bigger than the other, on a scale where 0 is equal. */
const ratioGap = (a: number, b: number) => Math.abs(Math.log(a / b));

/** 0 for a twin; the bigger, the less alike. */
function difference(car: Car, other: Car) {
  const price = ratioGap(other.price, car.price);
  const bothHave = (key: "hp" | "acceleration") => car[key] > 0 && other[key] > 0;
  const gaps = [
    WEIGHT.price * price,
    price > NEAR_PRICE ? WEIGHT.farPrice : 0,
    WEIGHT.length * Math.abs(other.lengthM / car.lengthM - 1),
    bothHave("hp") ? WEIGHT.power * ratioGap(other.hp, car.hp) : UNKNOWN.power,
    bothHave("acceleration")
      ? WEIGHT.acceleration * ratioGap(other.acceleration, car.acceleration)
      : UNKNOWN.acceleration,
    other.seats === car.seats ? 0 : WEIGHT.seats,
    PLUG[other.fuel] === PLUG[car.fuel] ? 0 : WEIGHT.plug
  ];
  return sum(gaps);
}

/** The most alike cars of other models, one version per model. */
export function similarCars(car: Car, cars: Car[], count: number) {
  const ownModel = modelKey(car);
  const ranked = cars
    .filter((other) => other.body === car.body && modelKey(other) !== ownModel)
    .map((other) => ({ other, gap: difference(car, other) }))
    .sort((a, b) => a.gap - b.gap);
  const found = new Map<string, Car>();
  for (const { other } of ranked) {
    if (found.size === count) break;
    if (!found.has(modelKey(other))) found.set(modelKey(other), other);
  }
  return [...found.values()];
}
