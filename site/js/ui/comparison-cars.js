// Adding a car to the comparison and taking it off, anywhere on the site.
import { STORED, writeStored } from "../data/storage.js";
import { starredCars, state } from "../store.js";
import { countCar } from "./car-events.js";
import { $, replayAnimation } from "./dom.js";
import { isCalm } from "./feedback.js";
import { isTabOpen } from "./tabs.js";
import { onRender, render } from "./view.js";

const COLORS = 12; // --c1 … --c12 in tokens.css

/** The colour of a car in the comparison, the same in every chart. */
export const colorOf = (car) => `var(--c${(starredCars().indexOf(car) % COLORS) + 1})`;

export function toggleCar(car) {
  car.starred = !car.starred;
  render();
  if (!car.starred) return;
  countCar("star", car);
  document.body.classList.add("howdone"); // the first steps are clear: the page explains less from now on
  writeStored(STORED.howDone, "1");
}

/**
 * A car added or taken off in its card changes the block of chosen cars at the top of the catalog. When that block is above
 * the screen, the models being looked at stay where they were.
 */
export function toggleKeepingPlace(car) {
  const rows = () => [...document.querySelectorAll("#restList li.mrow .row")];
  const topOf = (row) => row.getBoundingClientRect().top;
  const isScrolled = isTabOpen("browse") && topOf($("restList")) < 0;
  const row = isScrolled && rows().find((other) => other.getBoundingClientRect().bottom > 0);
  if (!row) return toggleCar(car);
  const { edit: id } = row.dataset;
  const before = topOf(row);
  toggleCar(car);
  const sameRow = rows().find((other) => other.dataset.edit === id);
  if (sameRow) window.scrollBy(0, topOf(sameRow) - before);
}

// ---- the logo and the counter answer when a car is added ----

const SWING_ANGLES = [0, -75, -40, 18, -8, 4, 0];
const SWING_TIME = 750; // ms
const NEEDLE_CENTER = "32 39.2"; // as in the logo in index.html
let isSwinging = false;

function angleAt(time) {
  const position = Math.min(time / SWING_TIME, 1) * (SWING_ANGLES.length - 1);
  const index = Math.min(Math.floor(position), SWING_ANGLES.length - 2);
  const step = position - index;
  const eased = step * step * (3 - 2 * step);
  return SWING_ANGLES[index] + (SWING_ANGLES[index + 1] - SWING_ANGLES[index]) * eased;
}

export function swingNeedle() {
  if (isSwinging || isCalm()) return;
  isSwinging = true;
  const needle = $("needle");
  let start = null;
  const draw = (now) => {
    start ??= now;
    if (now - start < SWING_TIME) {
      needle.setAttribute("transform", `rotate(${angleAt(now - start).toFixed(2)} ${NEEDLE_CENTER})`);
      requestAnimationFrame(draw);
    } else {
      needle.removeAttribute("transform");
      isSwinging = false;
    }
  };
  requestAnimationFrame(draw);
}

/** On a phone the logo may be scrolled away, the tabs never are. */
export const popCounter = () => replayAnimation($("tabCount"), "pop");

export function initComparisonCars() {
  onRender(() => {
    $("tabCount").textContent = starredCars().length || "";
  });
  document.addEventListener("keydown", (event) => {
    // ✕ inside another button is a <span role="button">, so it needs its own answer to the keyboard
    if (!["Enter", " "].includes(event.key) || !event.target.matches?.("span[data-star]")) return;
    event.preventDefault();
    toggleCar(state.cars.find(({ id }) => id === event.target.dataset.star));
  });
}
