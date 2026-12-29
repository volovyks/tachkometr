// The range of an electric car as people meet it: official, real and in winter.
import type { Car } from "../types.ts";

export const WINTER_LOSS_PCT = 30; // what heating takes
const WINTER_STEP = 10; // km

export const winterRange = ({ range }: Pick<Car, "range">) =>
  Math.round((range * (1 - WINTER_LOSS_PCT / 100)) / WINTER_STEP) * WINTER_STEP;

/** «602 / 510 / ❄ 360 км» */
export const rangesText = (car: Pick<Car, "range" | "officialRange">) =>
  `${[car.officialRange, car.range].filter((km) => km > 0).join(" / ")} / ❄ ${winterRange(car)} км`;
