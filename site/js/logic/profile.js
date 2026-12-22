// The profile of a car: its place among all cars of the catalog in each characteristic, from 0 (the worst) to 1 (the best).
import { average, countBelow, countUpTo, sortedNumbers } from "./numbers.js";

export const PROFILE_AXES = [
  { key: "power", valueOf: (car) => car.hp, best: "high" },
  { key: "acceleration", valueOf: (car) => car.acceleration, best: "low" },
  { key: "economy", valueOf: (car, cost) => cost.energyPerKm, best: "low" }, // per km, so that 0 km a year works too
  { key: "ownership", valueOf: (car, cost) => cost.total, best: "low" },
  { key: "clearance", valueOf: (car) => car.clearance, best: "high" },
  { key: "seats", valueOf: (car) => car.seats, best: "high" },
  { key: "length", valueOf: (car) => car.lengthM, best: "high" }
];

/** Returns a function: car → { [axis key]: { value, score } }. Both are null when the catalog has no figure. */
export function profileScale(cars, costOf) {
  const axes = PROFILE_AXES.map((axis) => ({
    ...axis,
    sorted: sortedNumbers(cars.map((car) => axis.valueOf(car, costOf(car))).filter((value) => value > 0))
  }));
  const place = (sorted, value) => {
    const [first, last] = [countBelow(sorted, value), countUpTo(sorted, value) - 1]; // of the cars with the same value
    return average(first, last) / (sorted.length - 1);
  };
  return (car) =>
    Object.fromEntries(
      axes.map(({ key, valueOf, best, sorted }) => {
        const value = valueOf(car, costOf(car));
        if (!(value > 0)) return [key, { value: null, score: null }];
        const score = place(sorted, value);
        return [key, { value, score: best === "high" ? score : 1 - score }];
      })
    );
}
