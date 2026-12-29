// Events about one car, for the visit statistics.
import { countEvent } from "./analytics.ts";
import { fullName } from "./names.ts";
import { tourMode } from "./tour/mode.ts";

/** The id goes last in the path: several versions may share a name and a year, and their numbers must not merge. */
export const carEventPath = (action, car) => `${action}/${car.id}`;

export const carEventTitle = (car) =>
  [fullName(car), car.hp > 0 && `${car.hp} к.с.`, car.drive].filter(Boolean).join(", ");

export function countCar(action, car) {
  if (!tourMode.isExample) countEvent(carEventPath(action, car), carEventTitle(car));
  else if (action === "open") countEvent(carEventPath("tour", car), carEventTitle(car));
}
