// On a page without the sidebar (phones, tablets, narrow windows) the filters open as a sheet over the list. It closes like the
// card of a car: «Показати N моделей», Esc, a press outside it or the phone's Back.
import { $, isNarrowPage } from "../dom.ts";
import { isCardOpen } from "../card/card.ts";
import { addStep, currentStep, STEP } from "../history-steps.ts";
import { tourMode } from "../tour/mode.ts";
import { drawFilters } from "./filters.ts";

const sheet = $<HTMLDetailsElement>("filters");
let areChipsOld = false; // the chips were not redrawn while the sheet was closed

const isOpenSheet = () => sheet.open && isNarrowPage();

/** Draws the chips now, or when the sheet opens: counting the models is the slowest part of the first load on a phone. */
export function drawSheet() {
  areChipsOld = isNarrowPage() && !sheet.open;
  if (!areChipsOld) drawFilters();
  return { isSheetClosed: areChipsOld };
}

function followToggle() {
  if (sheet.open && areChipsOld) drawSheet();
  $("fbtn").setAttribute("aria-expanded", String(sheet.open));
  document.body.classList.toggle("fopen", sheet.open);
  if (!isNarrowPage()) return;
  const hasStep = currentStep() === STEP.filters;
  if (sheet.open && !hasStep) addStep(STEP.filters);
  else if (!sheet.open && hasStep) history.back();
}

function closeByOutsidePress(event: MouseEvent) {
  if (!isOpenSheet() || tourMode.isOn || (event.target as Element).closest(".bside, #hpop, dialog")) return;
  event.preventDefault(); // the press only closes the sheet
  event.stopPropagation();
  sheet.open = false;
}

export function initFilterSheet() {
  sheet.open = !isNarrowPage();
  sheet.addEventListener("toggle", followToggle);
  $("fbtn").addEventListener("click", () => {
    sheet.open = !sheet.open;
  });
  $("fdone").addEventListener("click", () => {
    sheet.open = false;
    if ($("restHead").getBoundingClientRect().top < 0) $("restHead").scrollIntoView();
  });
  window.addEventListener("click", closeByOutsidePress, true);
  window.addEventListener("popstate", () => {
    if (isOpenSheet() && currentStep() !== STEP.filters) sheet.open = false;
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !isOpenSheet() || isCardOpen() || tourMode.isOn) return;
    event.preventDefault();
    sheet.open = false;
    $("fbtn").focus();
  });
}
