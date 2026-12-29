// Links that show something: #car=<id> a car, #compare=<id>,<id> a comparison, #how-<topic> a part of «Як ми рахуємо».
import type { Car } from "../types.ts";
import { carById } from "../store.ts";
import { countEvent } from "./analytics.ts";
import { countCar } from "./car-events.ts";
import { isCardOpen, openCard } from "./card/card.ts";
import { showSharedList } from "./compare/shared-list.ts";
import { replaceAddress, replaceStep, STEP } from "./history-steps.ts";
import { openHow, sectionOfAddress } from "./how.ts";
import { currentTab, isTab, openTab } from "./tabs.ts";
import { endTour } from "./tour/tour.ts";

const CAR_LINK = /^#car=(.+)$/;
const OLD_CAR_LINK = /^#my=([^~]+)~\d+$/; // «Моє авто», gone since: the car and its mileage
const COMPARISON_LINK = /^#compare=(.+)$/;

/** How a visit from «Поділитися» is counted, by the mark in its link (takeShareMark). */
const SHARED_KIND: Record<string, string> = { share: "compare", car: "car", my: "my" };
let sharedKind: string | undefined; // counted once, with the first thing the link shows

function countShared(count: (action: string) => void) {
  if (sharedKind) count(`fromshare/${sharedKind}`);
  sharedKind = undefined;
}

function showCar(car: Car) {
  if (isCardOpen()) return;
  endTour(); // a link opened while the tour is on wins over it
  // no step of its own: browsers skip a step added without a press, and Back would leave the site anyway
  replaceStep(STEP.linkedCard, "#browse");
  openTab("browse", { keepAddress: true });
  openCard(car);
  countShared((action) => countCar(action, car));
}

function showComparison(cars: Car[]) {
  endTour();
  showSharedList(cars.map(({ id }) => id));
  replaceStep(null, "#compare");
  openTab("compare", { keepAddress: true });
  countShared((path) => countEvent(path, "Відкрили підбірку за посиланням"));
}

/** The cars a link names; those no longer in the catalog are left out. */
function linkedCars(pattern: RegExp) {
  const ids = location.hash.match(pattern)?.[1];
  return ids
    ? decodeURIComponent(ids)
        .split(",")
        .map(carById)
        .filter((car) => car !== undefined)
    : [];
}

function followAddress() {
  const section = sectionOfAddress();
  if (section) return openHow(section);
  const [car] = [...linkedCars(CAR_LINK), ...linkedCars(OLD_CAR_LINK)];
  if (car) return showCar(car);
  const cars = linkedCars(COMPARISON_LINK);
  if (cars.length) return showComparison(cars);
  const tab = location.hash.slice(1);
  if (isTab(tab)) openTab(tab, { keepAddress: true });
  else replaceAddress(`#${currentTab()}`); // otherwise a reload or a bookmark would keep trying it
}

/** Call once the catalog is loaded. */
export function startRoutes(shareMark: string) {
  sharedKind = SHARED_KIND[shareMark];
  followAddress();
  window.addEventListener("hashchange", followAddress);
}
