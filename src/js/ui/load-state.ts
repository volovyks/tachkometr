// What the page shows around the loading of the catalog: how much is in it, or that it could not be loaded.
import { sortedNumbers } from "../logic/numbers.ts";
import { defaults, state } from "../store.ts";
import { $, onPress } from "./dom.ts";
import { formatNumber } from "./text.ts";

const ROUND_TO = 100; // cars
const RARE_OLD_CARS = 0.005; // the share of cars older than the first year that is named

function coverageText() {
  const years = sortedNumbers(state.cars.map(({ year }) => year));
  const first = years[Math.floor(years.length * RARE_OLD_CARS)];
  const count = Math.floor(state.cars.length / ROUND_TO) * ROUND_TO;
  return `У каталозі ${formatNumber(count)}+ версій авто, переважно ${first}–${years.at(-1)} років. `;
}

export function showLoaded() {
  document.body.classList.remove("booting");
  $("coverage").textContent = coverageText();
  $("coverage2").textContent = coverageText();
  for (const link of document.querySelectorAll("[data-fb]"))
    Object.assign(link, { href: defaults.feedbackUrl, hidden: false });
}

/** The same message and the same way out on every tab that needs the cars. */
export function showLoadError() {
  document.body.classList.replace("booting", "loadfail");
  document.querySelector("#restList .skel")?.classList.add("failed");
  for (const box of document.querySelectorAll<HTMLElement>(".loaderr")) box.hidden = false;
  onPress("[data-reload]", () => location.reload());
}
